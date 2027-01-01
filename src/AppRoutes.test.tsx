import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useNavigate } from "react-router-dom";
import App, { AppRoutes } from "./App";
import { useSettingsStore } from "@/store/settingsStore";
import { useSessionStore } from "@/store/sessionStore";
import { useAccountStore } from "@/store/accountStore";
import type { Account } from "@/models/account";
import { createAccountSheetState } from "@/pages/Accounts/accountSheetNavigation";

vi.mock("@/hooks/useFileAuthGuard", () => ({ useFileAuthGuard: () => undefined }));
vi.mock("@/pages/RootRedirect", () => ({ default: () => <div>홈</div> }));
vi.mock("@/pages/Auth", () => ({ default: () => <div>잠금 해제</div> }));

const avatars = vi.hoisted(() => vi.fn());
vi.mock("@/components/AccountAvatar", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/components/AccountAvatar")>();
  return {
    ...original,
    AccountAvatar: (props: React.ComponentProps<typeof original.AccountAvatar>) => {
      avatars(props.account.title);
      return <original.AccountAvatar {...props} />;
    },
  };
});

const account: Account = {
  id: 91, title: "합성 테스트 계정", templateId: "default-template", description: "", tags: ["업무"],
  favorite: false, createdAt: 0, updatedAt: 0,
  fields: [{ id: "test-email", label: "이메일", value: "synthetic@example.invalid", type: "email", order: 0 }],
};

const OpenSheetOutsideList = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate("/accounts/92", { state: createAccountSheetState("synthetic.json") })}>
      목록 밖에서 열기
    </button>
  );
};

describe("계정 상세 경로", () => {
  const originalSession = useSessionStore.getState();
  const originalAccounts = useAccountStore.getState().accounts;
  beforeEach(() => {
    useSessionStore.setState({ activeFileName: "synthetic.json", initialized: true, salt: null, cryptoKey: null });
    useAccountStore.setState({ accounts: [account] });
  });
  afterEach(() => {
    useSessionStore.setState(originalSession);
    useAccountStore.setState({ accounts: originalAccounts });
  });

  it("목록에서 열면 동일 검색 문맥을 유지하고 닫기 후 행 포커스를 복구한다", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/accounts"]}><AppRoutes /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Search" }));
    const input = screen.getByPlaceholderText(/제목이나 이메일로 검색/);
    await user.type(input, "합성");
    const row = screen.getByText(account.title).closest("article")!;
    await user.click(row);
    // Lazy-loaded sheet may resolve after the default 1s under parallel CI load.
    // Assert the same visible dialog, content, inert background and focus restoration.
    const dialog = await screen.findByRole("dialog", { name: account.title }, { timeout: 5000 });
    expect(within(dialog).getByText("synthetic@example.invalid")).toBeInTheDocument();
    expect(input).toHaveValue("합성");
    expect(input.closest("[inert]")).not.toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/제목이나 이메일로 검색/)).toBe(input);
    expect(row).toHaveFocus();
  });

  it("상세 열기/닫기와 무관한 동기화 상태 변경은 다른 계정 행을 다시 그리지 않는다", async () => {
    const other = { ...account, id: 92, title: "다른 합성 계정" };
    useAccountStore.setState({ accounts: [account, other] });
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/accounts"]}><AppRoutes /></MemoryRouter>);
    avatars.mockClear();
    await user.click(screen.getByRole("button", { name: /합성 테스트 계정/ }));
    const dialog = await screen.findByRole("dialog", { name: account.title });
    expect(avatars.mock.calls.filter(([title]) => title === other.title)).toHaveLength(0);
    avatars.mockClear();
    act(() => useAccountStore.setState({ syncStatus: "syncing" }));
    expect(avatars).not.toHaveBeenCalled();
    act(() => useAccountStore.setState({ syncStatus: "idle" }));
    await user.click(within(dialog).getByRole("button", { name: "닫기" }));
    expect(avatars.mock.calls.filter(([title]) => title === other.title)).toHaveLength(0);
  });

  it("자동잠금 표시의 초 단위 갱신은 열린 계정 목록을 다시 그리지 않는다", async () => {
    const originalSettings = useSettingsStore.getState();
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    useSessionStore.setState({ cryptoKey: key, salt: new Uint8Array(16) });
    useSettingsStore.setState({ autoLockTimeout: "1m" });
    window.history.replaceState(null, "", "/accounts");
    const view = render(<App />);
    try {
      expect(await screen.findByRole("timer")).toHaveTextContent("01:00");
      avatars.mockClear();
      await waitFor(() => expect(screen.getByRole("timer")).not.toHaveTextContent("01:00"), { timeout: 5000 });
      expect(avatars).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      useSettingsStore.setState(originalSettings);
      window.history.replaceState(null, "", "/");
    }
  });

  it("직접 진입은 전체 화면 상세 대신 목록을 연다", async () => {
    render(<MemoryRouter initialEntries={["/accounts/91"]}><AppRoutes /></MemoryRouter>);
    expect(await screen.findByTestId("accounts-header-title")).toBeInTheDocument();
    expect(screen.getByTestId("account-title")).toHaveTextContent(account.title);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("검색으로 숨은 계정의 시트가 열리면 검색을 풀어 목록에 그 계정을 보인다", async () => {
    useAccountStore.setState({ accounts: [account, { ...account, id: 92, title: "방금 저장한 계정", tags: [] }] });
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/accounts"]}><AppRoutes /><OpenSheetOutsideList /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Search" }));
    await user.type(screen.getByPlaceholderText(/제목이나 이메일로 검색/), "합성 테스트");
    expect(screen.getAllByTestId("account-title")).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "목록 밖에서 열기" }));

    expect(await screen.findByRole("dialog", { name: "방금 저장한 계정" })).toBeInTheDocument();
    expect(screen.getAllByTestId("account-title").map((title) => title.textContent)).toContain("방금 저장한 계정");
  });

  it("열린 상세와 배경 목록은 볼트가 닫히면 함께 제거된다", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/accounts"]}><AppRoutes /></MemoryRouter>);
    await user.click(screen.getByTestId("account-title"));
    await screen.findByRole("dialog", { name: account.title });
    act(() => useSessionStore.setState({ activeFileName: null, initialized: false }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText(account.title)).not.toBeInTheDocument();
  });

  it("암호화 세션 키가 사라지는 즉시 상세의 노출을 중단한다", async () => {
    const cryptoKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    useSessionStore.setState({ cryptoKey, salt: new Uint8Array(16) });
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/accounts"]}><AppRoutes /></MemoryRouter>);
    await user.click(screen.getByTestId("account-title"));
    await screen.findByRole("dialog", { name: account.title });
    act(() => useSessionStore.setState({ cryptoKey: null }));
    expect(await screen.findByText("잠금 해제")).toBeInTheDocument();
    expect(screen.queryByText(account.title)).not.toBeInTheDocument();
    expect(screen.queryByText("synthetic@example.invalid")).not.toBeInTheDocument();
  });
});
