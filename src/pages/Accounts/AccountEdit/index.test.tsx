import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useParams } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";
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
const mockDeleteAccount = vi.fn();
let mockAccounts: unknown[] = [];

vi.mock("@/store/accountStore", () => ({
  useAccountStore: (selector: (state: unknown) => unknown) =>
    selector({
      accounts: mockAccounts,
      addAccount: mockAddAccount,
      updateAccount: mockUpdateAccount,
      deleteAccount: mockDeleteAccount,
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

beforeEach(() => {
  useSessionStore.setState({ initialized: true });
});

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
      "오류가 발생했습니다. 잠시 후 다시 시도해 주십시오.",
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
    const labels = Array.from(document.querySelectorAll('[data-field-label]')).map(
      (el) => el.getAttribute("data-field-label"),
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
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    const picker = screen.getByRole("button", { name: "자주 쓰는 사이트에서 선택" });
    const urlInput = screen.getByLabelText(/웹사이트 URL/);
    expect(switchEl.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(picker.compareDocumentPosition(urlInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("① 새 계정: 스위치 켜짐, 웹사이트 URL 입력 보임", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    expect(switchEl).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("웹사이트 URL (자동완성용)")).toBeInTheDocument();
  });

  it("② 스위치 끄면 웹사이트 URL·패키지명 입력과 사이트 선택 버튼 숨김", async () => {
    const user = userEvent.setup();
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    await user.click(switchEl);
    expect(screen.queryByLabelText("웹사이트 URL (자동완성용)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("안드로이드 패키지명 (자동완성용)")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "자주 쓰는 사이트에서 선택" })).not.toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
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
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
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
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    const switchEl = screen.getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    expect(switchEl).toHaveAttribute("aria-checked", "false");
  });

  it("⑥ 스위치 토글 시 안내 문장 표시/숨김", async () => {
    const user = userEvent.setup();
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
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
    await user.click(screen.getByRole("button", { name: /자동완성 설정/ }));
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
    vi.mocked(useParams).mockReturnValue({ id: undefined });
  });

  it("아이콘 변경 행을 누르면 선택 창이 열리고 별도 '변경' 버튼은 없다", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.queryByRole("button", { name: "변경" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "아이콘 변경" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("아이콘 선택");
  });

  it("아이콘 변경 행이 헤더 밖 제목 앞에 있다", () => {
    renderPage();

    const headerButtons = within(screen.getByRole("banner")).getAllByRole("button");
    expect(headerButtons.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual([
      "뒤로 가기",
      "저장",
    ]);
    expect(screen.getByRole("button", { name: "아이콘 변경" }).compareDocumentPosition(screen.getByLabelText("제목")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("자동")).not.toBeInTheDocument();
  });

  it("제목도 아이콘도 없으면 기본 그림을, 제목을 쓰면 첫 글자를 보여 준다", async () => {
    const user = userEvent.setup();
    renderPage();

    const iconButton = screen.getByRole("button", { name: "아이콘 변경" });
    expect(iconButton.querySelector("svg")).toBeInTheDocument();

    await user.type(screen.getByLabelText("제목"), "우리집");
    expect(iconButton.querySelector("svg.lucide-image-plus")).not.toBeInTheDocument();
    expect(iconButton).toHaveTextContent("우");
  });
});

describe("AccountEdit - 자동완성 대상", () => {
  const savedAccount = {
    id: 1,
    templateId: "",
    title: "합성 계정",
    tags: [],
    favorite: false,
    createdAt: 1,
    updatedAt: 1,
    fields: [],
    websiteUrl: "https://nid.naver.com",
    domain: "naver.com",
    packageName: "com.nhn.android.search",
    packageNames: ["com.nhn.android.search"],
  };
  const urlInput = () => screen.getByLabelText("웹사이트 URL (자동완성용)");
  const packageInput = () => screen.getByLabelText("안드로이드 패키지명 (자동완성용)");
  const save = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(mockUpdateAccount).toHaveBeenCalledTimes(1));
    return mockUpdateAccount.mock.calls[0][0];
  };

  beforeEach(() => {
    mockUpdateAccount.mockReset();
    mockAccounts = [savedAccount];
    vi.mocked(useParams).mockReturnValue({ id: "1" });
  });

  afterEach(() => {
    vi.mocked(useParams).mockReturnValue({ id: undefined });
  });

  it("저장한 계정의 URL을 바꾸면 도메인도 새 주소로 저장한다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    await user.clear(urlInput());
    await user.type(urlInput(), "https://new-synthetic.example/login");
    expect(await save(user)).toMatchObject({
      websiteUrl: "https://new-synthetic.example/login",
      domain: "new-synthetic.example",
      packageNames: ["com.nhn.android.search"],
    });
  });

  it("URL을 지우면 도메인도 지운다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    await user.clear(urlInput());
    const saved = await save(user);
    expect(saved.websiteUrl).toBeUndefined();
    expect(saved.domain).toBeUndefined();
  });

  it("URL을 건드리지 않으면 프리셋 도메인을 유지한다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    expect((await save(user)).domain).toBe("naver.com");
  });

  it("패키지명은 고친 값 그대로 저장하고 도메인은 바꾸지 않는다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    await user.clear(packageInput());
    await user.type(packageInput(), "com.example.one, com.example.two");
    expect(await save(user)).toMatchObject({
      packageName: "com.example.one",
      packageNames: ["com.example.one", "com.example.two"],
      domain: "naver.com",
    });
  });

  it("패키지명을 지우면 앱 대상이 남지 않는다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    await user.clear(packageInput());
    const saved = await save(user);
    expect(saved.packageName).toBeUndefined();
    expect(saved.packageNames).toBeUndefined();
  });

  it("프리셋을 고른 뒤 URL을 바꾸면 패키지명이 어디서 왔는지 알린다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    await user.click(screen.getByRole("button", { name: "자주 쓰는 사이트에서 선택" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    await user.click(within(dialog).getAllByRole("button", { name: /Naver/ })[0]);
    await user.click(within(dialog).getByRole("button", { name: "선택 완료" }));
    expect(screen.queryByText(/Naver에서 가져온 앱입니다/)).not.toBeInTheDocument();
    await user.clear(urlInput());
    await user.type(urlInput(), "https://other.example");
    expect(screen.getByText(/Naver에서 가져온 앱입니다/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "선택 취소" })).not.toBeInTheDocument();
    await user.clear(packageInput());
    expect(screen.queryByText(/Naver에서 가져온 앱입니다/)).not.toBeInTheDocument();
  });
});

describe("AccountEdit - 이름이 빈 항목", () => {
  const withFields = (fields: unknown[]) => {
    mockUpdateAccount.mockReset();
    mockAccounts = [{
      id: 1, templateId: "", title: "합성 계정", tags: [], favorite: false,
      createdAt: 1, updatedAt: 1, fields,
    }];
    vi.mocked(useParams).mockReturnValue({ id: "1" });
  };

  afterEach(() => {
    vi.mocked(useParams).mockReturnValue({ id: undefined });
  });

  it("값이 있으면 저장하지 않고 이름 칸에서 알린 뒤, 이름을 적으면 저장한다", async () => {
    withFields([{ id: "a", accountId: 1, label: " ", type: "text", value: "지키기", order: 1 }]);
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    await user.click(screen.getByRole("button", { name: "저장" }));
    const name = screen.getByPlaceholderText("항목 이름");
    expect(mockUpdateAccount).not.toHaveBeenCalled();
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toBeInvalid();
    expect(name).toHaveAccessibleDescription(/항목 이름을 입력해 주십시오/);
    expect(screen.getByDisplayValue("지키기")).toBeInTheDocument();

    await user.type(name, "메모");
    await user.click(screen.getByRole("button", { name: "항목 변경 완료" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(mockUpdateAccount).toHaveBeenCalledTimes(1));
    expect(mockUpdateAccount.mock.calls[0][0].fields[0]).toMatchObject({ value: "지키기" });
  });

  it("이름과 값이 모두 비면 그 항목만 빼고 저장한다", async () => {
    withFields([
      { id: "a", accountId: 1, label: "", type: "text", value: "", order: 1 },
      { id: "b", accountId: 1, label: "메모", type: "text", value: "", order: 2 },
    ]);
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(mockUpdateAccount).toHaveBeenCalledTimes(1));
    expect(mockUpdateAccount.mock.calls[0][0].fields.map((f: { id: string }) => f.id)).toEqual(["b"]);
  });
});

describe("AccountEdit - 새 순서와 삭제", () => {
  beforeEach(() => {
    vi.mocked(useParams).mockReturnValue({ id: "1" });
    mockUpdateAccount.mockReset();
    mockDeleteAccount.mockReset();
    mockAccounts = [{
      id: 1, templateId: "login", title: "합성 계정", tags: [], favorite: false, createdAt: 0, updatedAt: 0,
      fields: [{ id: "f1", accountId: 1, label: "첫 항목", type: "text", value: "A", order: 1 },
        { id: "f2", accountId: 1, label: "둘째 항목", type: "text", value: "B", order: 2 }],
      passkeys: [{}],
    }];
  });
  afterEach(() => vi.mocked(useParams).mockReturnValue({ id: undefined }));

  it("버튼으로 새 순서 저장 시 ID와 값 유지, 처음/끝 이동 비활성", async () => {
    renderPage("/accounts/1/edit");
    expect(screen.getByRole("button", { name: "첫 항목 위로 이동" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "둘째 항목 아래로 이동" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "둘째 항목 위로 이동" }));
    expect(screen.getByRole("button", { name: "둘째 항목 위로 이동" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(mockUpdateAccount).toHaveBeenCalledTimes(1));
    expect(mockUpdateAccount.mock.calls[0][0].fields.map(({ id, value, order }: { id: string; value: string; order: number }) => [id, value, order])).toEqual([["f2", "B", 1], ["f1", "A", 2]]);
  });

  it("새 항목을 추가하면 이름 편집이 바로 열리고 체크 없이 상단 저장 시 이름과 ID·값이 반영된다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    await user.click(screen.getByRole("button", { name: "항목 추가" }));
    const added = screen.getByTestId("account-field-editor-list").lastElementChild as HTMLElement;
    const name = within(added).getByLabelText("항목 이름");
    expect(name).toHaveFocus();
    await user.type(name, "추가 이름");
    await user.type(within(added).getByLabelText("이름 없는 항목 내용"), "C");
    await user.click(screen.getByRole("button", { name: "첫 항목 항목 수정" }));
    await user.clear(screen.getAllByLabelText("항목 이름")[0]);
    await user.type(screen.getAllByLabelText("항목 이름")[0], "변경 이름");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(mockUpdateAccount).toHaveBeenCalledTimes(1));
    expect(mockUpdateAccount.mock.calls[0][0].fields).toMatchObject([
      { id: "f1", label: "변경 이름", value: "A", order: 1 },
      { id: "f2", label: "둘째 항목", value: "B", order: 2 },
      { label: "추가 이름", value: "C", order: 3 },
    ]);
  });

  it("기존 이름을 비운 미완료 초안은 저장을 막고 해당 이름 입력에 오류를 표시한다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    await user.click(screen.getByRole("button", { name: "첫 항목 항목 수정" }));
    const name = screen.getByLabelText("항목 이름");
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(mockUpdateAccount).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("항목 이름을 입력해 주십시오");
    await waitFor(() => expect(name).toHaveFocus());
    expect(screen.getByLabelText("첫 항목 내용")).toHaveValue("A");
  });

  it("비운 기존 이름에서 체크를 눌러도 필드가 제거되지 않고 이름 오류를 표시한다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    await user.click(screen.getByRole("button", { name: "첫 항목 항목 수정" }));
    const name = screen.getByLabelText("항목 이름");
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "항목 변경 완료" }));
    expect(name).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent("항목 이름을 입력해 주십시오");
    expect(screen.getByLabelText("첫 항목 내용")).toHaveValue("A");
    expect(mockUpdateAccount).not.toHaveBeenCalled();
  });

  it("호환 불가 종류의 미완료 초안은 삭제 확인 전 저장하지 않고 취소 시 원래 값을 유지한다", async () => {
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    await user.click(screen.getByRole("button", { name: "첫 항목 항목 수정" }));
    await user.selectOptions(screen.getByLabelText("첫 항목 종류"), "number");
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(mockUpdateAccount).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "취소" }));
    expect(screen.getByLabelText("첫 항목 내용")).toHaveValue("A");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "값을 비우고 저장" }));
    await waitFor(() => expect(mockUpdateAccount).toHaveBeenCalledTimes(1));
    expect(mockUpdateAccount.mock.calls[0][0].fields).toMatchObject([
      { id: "f1", type: "number", value: "", order: 1 },
      { id: "f2", type: "text", value: "B", order: 2 },
    ]);
  });

  it("삭제는 확인과 패스키 경고, 취소 후 유지, 실패 후 재시도", async () => {
    mockDeleteAccount.mockRejectedValueOnce(new Error("저장 공간이 부족합니다")).mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    renderPage("/accounts/1/edit");
    await user.click(screen.getByRole("button", { name: "계정 삭제" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("패스키도 함께 삭제됩니다");
    await user.click(screen.getByRole("button", { name: "취소" }));
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "계정 삭제" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "삭제" }));
    await waitFor(() => expect(screen.getByTestId("confirm-dialog-error")).toHaveTextContent("저장 공간이 부족합니다"));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "삭제" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockDeleteAccount.mock.calls).toEqual([[1], [1]]);
  });
});
describe("AccountEdit - 접힌 태그 편집", () => {
  it("태그 입력은 추가 버튼으로 열고 기존 확정·삭제 동작은 유지한다", async () => {
    vi.mocked(useParams).mockReturnValue({ id: undefined });
    mockAccounts = [];
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByPlaceholderText("태그 입력 후 엔터")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "태그 추가" }));
    const input = screen.getByPlaceholderText("태그 입력 후 엔터");
    expect(input).toHaveFocus();
    await user.type(input, "개인{Enter}");
    await user.click(screen.getByRole("button", { name: "태그 입력 닫기" }));
    expect(screen.queryByPlaceholderText("태그 입력 후 엔터")).not.toBeInTheDocument();
    expect(screen.getByTestId("tag-chip-개인")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "개인 태그 삭제" }));
    expect(screen.queryByTestId("tag-chip-개인")).not.toBeInTheDocument();
  });
});