import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useParams } from "react-router-dom";
import AccountEdit from "./index";
import { KiyoAutofill } from "@/plugins/kiyoautofill";

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useParams: vi.fn(() => ({ id: undefined })),
  };
});

const mockAddAccount = vi.fn();
const mockUpdateAccount = vi.fn();
let mockAccounts: unknown[] = [];

vi.mock("@/store/accountStore", () => ({
  useAccountStore: (selector: (state: unknown) => unknown) =>
    selector({
      accounts: mockAccounts,
      addAccount: mockAddAccount,
      updateAccount: mockUpdateAccount,
    }),
}));

const mockTemplates: { id: string; name: string; fields: unknown[]; description: string; icon: string; sortOrder: number; createdAt: number; updatedAt: number; autofillEnabled?: boolean }[] = [];

vi.mock("@/store/templateStore", () => ({
  useTemplateStore: (selector: (state: unknown) => unknown) =>
    selector({
      templates: mockTemplates,
      loadTemplates: vi.fn(),
    }),
}));

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const renderPage = (path: string = "/accounts/new") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AccountEdit />
    </MemoryRouter>,
  );

describe("AccountEdit (Plan-A1)", () => {
  beforeEach(() => {
    mockAddAccount.mockReset();
    mockUpdateAccount.mockReset();
    mockAccounts = [];
  });

  it("① 신규 계정: 제목 + 저장 → addAccount 호출", async () => {
    mockAddAccount.mockResolvedValue({ id: 5 });
    const user = userEvent.setup();
    renderPage();

    const titleInput = screen.getByRole("textbox", { name: /제목|타이틀|title/i });
    await user.type(titleInput, "Test");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(mockAddAccount).toHaveBeenCalledTimes(1);
    });
    expect(mockAddAccount.mock.calls[0][0].title).toBe("Test");
  });

  it("② addAccount 실패 (영문) → 인라인 에러 영역 + fallback 한국어", async () => {
    mockAddAccount.mockRejectedValueOnce(new Error("Invalid PIN"));
    const user = userEvent.setup();
    renderPage();

    const titleInput = screen.getByRole("textbox", { name: /제목|타이틀|title/i });
    await user.type(titleInput, "Test");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(screen.getByTestId("account-edit-error")).toBeInTheDocument();
    });
    expect(screen.getByTestId("account-edit-error")).toHaveTextContent(
      "오류가 발생했습니다. 잠시 후 다시 시도해주세요.",
    );
  });

  it("②-2 addAccount 실패 (한국어 메시지) → 그대로 노출", async () => {
    mockAddAccount.mockRejectedValueOnce(new Error("저장 공간이 부족합니다"));
    const user = userEvent.setup();
    renderPage();

    const titleInput = screen.getByRole("textbox", { name: /제목|타이틀|title/i });
    await user.type(titleInput, "Test");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(screen.getByTestId("account-edit-error")).toBeInTheDocument();
    });
    expect(screen.getByTestId("account-edit-error")).toHaveTextContent(
      "저장 공간이 부족합니다",
    );
  });

  it("③ 저장 성공 시 에러 영역 없음", async () => {
    mockAddAccount.mockResolvedValue({ id: 7 });
    const user = userEvent.setup();
    renderPage();

    const titleInput = screen.getByRole("textbox", { name: /제목|타이틀|title/i });
    await user.type(titleInput, "New");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(mockAddAccount).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("account-edit-error")).not.toBeInTheDocument();
  });
});

describe("AccountEdit - 직접 입력", () => {
  it("빈 양식은 내용(긴 텍스트) 필드 하나로 시작한다", () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/accounts/new", state: { templateId: "default-template" } }]}>
        <AccountEdit />
      </MemoryRouter>,
    );
    const labels = Array.from(document.querySelectorAll('input[placeholder="항목 이름"]')).map(
      (el) => (el as HTMLInputElement).value,
    );
    expect(labels).toEqual(["내용"]);
    expect(document.querySelector("textarea[data-field-value]")).not.toBeNull();
  });
});

describe("AccountEdit - 자동완성 사용 스위치 (FR-12)", () => {
  beforeEach(() => {
    mockAddAccount.mockReset();
    mockUpdateAccount.mockReset();
    mockAccounts = [];
  });

  it("사이트 선택 버튼은 자동완성 스위치 다음, 웹사이트 URL 입력 앞에 있다", () => {
    renderPage();
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    const picker = screen.getByRole("button", { name: /자주 쓰는 사이트에서 선택/ });
    const urlInput = screen.getByLabelText(/웹사이트 URL/);
    expect(switchEl.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(picker.compareDocumentPosition(urlInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("① 새 계정: 스위치 켜짐, 웹사이트 URL 입력 보임", () => {
    renderPage();
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    expect(switchEl).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("웹사이트 URL (자동완성용)")).toBeInTheDocument();
  });

  it("② 스위치 끄면 웹사이트 URL·패키지명 입력과 사이트 선택 버튼 숨김", async () => {
    const user = userEvent.setup();
    renderPage();
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    await user.click(switchEl);
    expect(screen.queryByLabelText("웹사이트 URL (자동완성용)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("안드로이드 패키지명 (자동완성용)")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /자주 쓰는 사이트에서 선택/ })).not.toBeInTheDocument();
  });

  it("③ 수정: 켜진 계정을 끄고 저장하면 updateAccount에 autofillEnabled: false, 원래 값 유지", async () => {
    const user = userEvent.setup();
    vi.mocked(useParams).mockReturnValue({ id: "1" });
    mockAccounts.push({
      id: 1,
      templateId: "login",
      title: "테스트",
      tags: [],
      favorite: false,
      fields: [
        { id: "f1", accountId: 1, label: "이메일", type: "email", value: "test@example.com", order: 1 },
        { id: "f2", accountId: 1, label: "비밀번호", type: "password", value: "secret123", order: 2 },
      ],
      createdAt: 0,
      updatedAt: 0,
      websiteUrl: "https://example.com",
      domain: "example.com",
      packageName: "com.example.app",
      packageNames: ["com.example.app"],
      autofillEnabled: true,
    });
    renderPage("/accounts/1");
    await user.type(screen.getByRole("textbox", { name: /제목|타이틀|title/i }), "수정");
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    await user.click(switchEl);
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(mockUpdateAccount).toHaveBeenCalledTimes(1);
    });
    const saved = mockUpdateAccount.mock.calls[0][0];
    expect(saved.autofillEnabled).toBe(false);
    expect(saved.websiteUrl).toBe("https://example.com");
    expect(saved.packageNames).toEqual(["com.example.app"]);
  });

  it("④ 수정: 꺼진 계정을 켜고 저장하면 autofillEnabled가 undefined", async () => {
    const user = userEvent.setup();
    vi.mocked(useParams).mockReturnValue({ id: "1" });
    mockAccounts.push({
      id: 1,
      templateId: "login",
      title: "테스트",
      tags: [],
      favorite: false,
      fields: [
        { id: "f1", accountId: 1, label: "이메일", type: "email", value: "test@example.com", order: 1 },
        { id: "f2", accountId: 1, label: "비밀번호", type: "password", value: "secret123", order: 2 },
      ],
      createdAt: 0,
      updatedAt: 0,
      autofillEnabled: false,
    });
    renderPage("/accounts/1");
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    expect(switchEl).toHaveAttribute("aria-checked", "false");
    await user.click(switchEl);
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(mockUpdateAccount).toHaveBeenCalledTimes(1);
    });
    const saved = mockUpdateAccount.mock.calls[0][0];
    expect(saved.autofillEnabled).toBeUndefined();
  });

  it("⑤ 템플릿이 꺼지면 새 계정 스위치도 꺼짐", () => {
    vi.mocked(useParams).mockReturnValue({ id: undefined });
    mockTemplates.push({
      id: "login",
      name: "로그인",
      description: "",
      icon: "",
      sortOrder: 0,
      fields: [],
      createdAt: 0,
      updatedAt: 0,
      autofillEnabled: false,
    });
    render(
      <MemoryRouter initialEntries={[{ pathname: "/accounts/new", state: { templateId: "login" } }]}>
        <AccountEdit />
      </MemoryRouter>,
    );
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    expect(switchEl).toHaveAttribute("aria-checked", "false");
  });

  it("⑥ 스위치 토글 시 안내 문장 표시/숨김", async () => {
    const user = userEvent.setup();
    renderPage();
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    expect(screen.queryByText(/설정 > 비밀번호 자동완성에서 '동기화'/)).not.toBeInTheDocument();
    await user.click(switchEl);
    expect(screen.getByText(/설정 > 비밀번호 자동완성에서 '동기화'/)).toBeInTheDocument();
    await user.click(switchEl);
    expect(screen.queryByText(/설정 > 비밀번호 자동완성에서 '동기화'/)).not.toBeInTheDocument();
  });

  it("⑦ 스위치를 바꿔 저장해도 자동완성 동기화는 호출하지 않는다", async () => {
    const user = userEvent.setup();
    vi.mocked(useParams).mockReturnValue({ id: "1" });
    vi.mocked(KiyoAutofill.syncAccountsFromReact).mockClear();
    mockAccounts.push({
      id: 1,
      templateId: "login",
      title: "테스트",
      tags: [],
      favorite: false,
      fields: [],
      createdAt: 0,
      updatedAt: 0,
    });
    renderPage("/accounts/1");
    await user.click(screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ }));
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(mockUpdateAccount).toHaveBeenCalledTimes(1);
    });
    expect(KiyoAutofill.syncAccountsFromReact).not.toHaveBeenCalled();
  });
});

describe("AccountEdit - 아이콘 선택 (FR-15)", () => {
  beforeEach(() => {
    mockAccounts = [];
  });

  it("헤더의 아이콘을 누르면 선택 창이 열리고 별도 '변경' 버튼은 없다", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.queryByRole("button", { name: "변경" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "아이콘 변경" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("아이콘 선택");
  });

  it("아이콘 버튼은 헤더에서 저장 버튼 바로 앞에 있고 옆에 글자가 없다", () => {
    renderPage();

    const headerButtons = within(screen.getByRole("banner")).getAllByRole("button");
    expect(headerButtons.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual([
      "뒤로 가기",
      "아이콘 변경",
      "저장",
    ]);
    expect(screen.queryByText("아이콘")).not.toBeInTheDocument();
    expect(screen.queryByText("자동")).not.toBeInTheDocument();
  });

  it("제목도 아이콘도 없으면 기본 그림을, 제목을 쓰면 첫 글자를 보여 준다", async () => {
    const user = userEvent.setup();
    renderPage();

    const iconButton = screen.getByRole("button", { name: "아이콘 변경" });
    expect(iconButton.querySelector("svg")).toBeInTheDocument();

    await user.type(screen.getByLabelText("제목"), "우리집");
    expect(iconButton.querySelector("svg")).not.toBeInTheDocument();
    expect(iconButton).toHaveTextContent("우");
  });
});
