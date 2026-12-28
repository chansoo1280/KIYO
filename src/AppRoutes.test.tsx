import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { useSessionStore } from "@/store/sessionStore";
import { useAccountStore } from "@/store/accountStore";
import type { Account } from "@/models/account";

vi.mock("@/hooks/useFileAuthGuard", () => ({ useFileAuthGuard: () => undefined }));
vi.mock("@/pages/RootRedirect", () => ({ default: () => <div>홈</div> }));
vi.mock("@/pages/Auth", () => ({ default: () => <div>잠금 해제</div> }));

const account: Account = {
  id: 91, title: "합성 테스트 계정", templateId: "default-template", description: "", tags: ["업무"],
  favorite: false, createdAt: 0, updatedAt: 0,
  fields: [{ id: "test-email", label: "이메일", value: "synthetic@example.invalid", type: "email", order: 0 }],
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
    const row = screen.getByTestId("account-title").closest("article")!;
    await user.click(row);
    const dialog = await screen.findByRole("dialog", { name: account.title });
    expect(within(dialog).getByText("synthetic@example.invalid")).toBeInTheDocument();
    expect(input).toHaveValue("합성");
    expect(input.closest("[inert]")).not.toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/제목이나 이메일로 검색/)).toBe(input);
    expect(row).toHaveFocus();
  });

  it("직접 진입은 목록 없이 기존 상세 페이지를 연다", async () => {
    render(<MemoryRouter initialEntries={["/accounts/91"]}><AppRoutes /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: account.title })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByTestId("accounts-header-title")).not.toBeInTheDocument();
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
