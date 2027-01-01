import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AccountList from "./index";

const mockAccountStoreState = {
  accounts: [] as Array<{ id: number; title: string; tags: string[]; fields: Array<{ label: string; type: string; value: string }>; favorite: boolean; websiteUrl?: string; domain?: string }>,
  init: vi.fn(),
  getAll: vi.fn(() => []),
  addAccount: vi.fn(),
  updateAccount: vi.fn(),
  deleteAccount: vi.fn(),
  getAccountById: vi.fn(),
  clearAccounts: vi.fn(),
  syncToAutofill: vi.fn(),
  syncStatus: "idle" as "idle" | "syncing" | "synced" | "failed",
  syncError: null as string | null,
};

vi.mock("@/store/accountStore", () => ({
  useAccountStore: (selector: (state: typeof mockAccountStoreState) => unknown) =>
    selector(mockAccountStoreState),
}));

const mockSessionState = {
  activeFileName: "test.json",
  cryptoKey: null,
  salt: null,
  initialized: false,
};

vi.mock("@/store/sessionStore", () => ({
  useSessionStore: (selector: (state: typeof mockSessionState) => unknown) =>
    selector(mockSessionState),
}));

const mockSettingsState = { autoBackupEnabled: false };

vi.mock("@/store/settingsStore", () => ({
  useSettingsStore: (selector: (state: typeof mockSettingsState) => unknown) =>
    selector(mockSettingsState),
}));

const mockAutoBackupStatusState = { status: "ok" as string };

vi.mock("@/store/autoBackupStatusStore", () => ({
  useAutoBackupStatusStore: (selector: (state: typeof mockAutoBackupStatusState) => unknown) =>
    selector(mockAutoBackupStatusState),
}));

vi.mock("@/components/AutoBackupNotice", () => ({
  AutoBackupNotice: () => null,
}));

vi.mock("@/plugins/kiyoclipboard", () => ({
  KiyoClipboard: { copy: vi.fn().mockResolvedValue(undefined), clear: vi.fn() },
}));

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const renderList = () =>
  render(
    <MemoryRouter initialEntries={["/accounts"]}>
      <AccountList />
    </MemoryRouter>,
  );

describe("AccountList (PR 1: useSessionStore.initialized 통합)", () => {
  beforeEach(() => {
    mockAccountStoreState.accounts = [];
    mockSessionState.initialized = false;
    mockSettingsState.autoBackupEnabled = false;
    mockAccountStoreState.syncStatus = "idle";
    mockAccountStoreState.syncError = null;
    mockAutoBackupStatusState.status = "ok";
    mockAccountStoreState.syncToAutofill.mockClear();
  });

  it("① !initialized (session) → Spinner + '계정을 불러오는 중...' 표시", () => {
    mockSessionState.initialized = false;
    renderList();
    expect(screen.getByTestId("accounts-loading")).toBeInTheDocument();
    expect(screen.getByTestId("spinner")).toBeInTheDocument();
    expect(screen.getByText("계정을 불러오는 중...")).toBeInTheDocument();
  });

  it("② initialized=true (session) + accounts 비어있음 → list 본문 (빈 결과)", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    renderList();
    expect(screen.queryByTestId("accounts-loading")).not.toBeInTheDocument();
    expect(screen.getByTestId("accounts-header-title")).toHaveTextContent("계정");
  });

  it("볼트 이름 변경과 관계없이 헤더 제목은 계정으로 유지된다", () => {
    mockSessionState.initialized = true;
    mockSessionState.activeFileName = "내 볼트.json";
    const { unmount } = renderList();
    expect(screen.getByTestId("accounts-header-title")).toHaveTextContent("계정");
    expect(screen.getByTestId("accounts-header-title")).not.toHaveTextContent(".json");
    unmount();
    mockSessionState.activeFileName = "renamed.json";
    renderList();
    expect(screen.getByTestId("accounts-header-title")).toHaveTextContent("계정");
    mockSessionState.activeFileName = "test.json";
  });

  it("③ initialized=true (session) + accounts 있음 → list 본문 렌더 (Spinner 없음)", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [
      {
        id: 1,
        title: "Test",
        tags: [],
        fields: [],
        favorite: false,
      },
    ];
    renderList();
    expect(screen.queryByTestId("accounts-loading")).not.toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
  });

  it("④ initialized=true + accounts 비어있음 + 검색 없음 → '계정이 없습니다' + '계정 추가' 버튼 표시", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    renderList();
    expect(screen.getByText("계정이 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /계정 추가/ })).toBeInTheDocument();
  });

  it("⑤ initialized=true + accounts 비어있음 + 검색 결과 없음 → '검색 결과가 없습니다' 표시", async () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    renderList();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Search/ }));
    const searchInput = screen.getByPlaceholderText(/제목이나 이메일로 검색/);
    await user.type(searchInput, "존재하지않는사이트");
    expect(screen.getByText("검색 결과가 없습니다.")).toBeInTheDocument();
  });

  it("검색을 열면 포커스되고 닫았다 다시 열면 검색 조건이 초기화된다", async () => {
    mockSessionState.initialized = true;
    const user = userEvent.setup();
    renderList();
    const search = screen.getByRole("button", { name: "Search" });
    await user.click(search);
    const input = screen.getByPlaceholderText(/제목이나 이메일로 검색/);
    expect(input).toHaveFocus();
    await user.type(input, "검색어");
    await user.click(search);
    expect(screen.queryByPlaceholderText(/제목이나 이메일로 검색/)).not.toBeInTheDocument();
    await user.click(search);
    expect(screen.getByPlaceholderText(/제목이나 이메일로 검색/)).toHaveValue("");
  });

  it("정렬 표시를 바꾸고 실제 정렬하되 즐겨찾기는 항상 우선한다", async () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [
      { id: 1, title: "B", tags: [], favorite: false, fields: [] },
      { id: 2, title: "Z", tags: [], favorite: true, fields: [] },
      { id: 3, title: "A", tags: [], favorite: false, fields: [] },
    ];
    const user = userEvent.setup();
    renderList();
    const sort = screen.getByRole("button", { name: "Sort" });
    const titles = () => screen.getAllByTestId("account-title").map((el) => el.textContent);
    expect(titles()).toEqual(["Z", "B", "A"]);
    expect(sort.textContent).toBe("");
    await user.click(sort);
    expect(sort.textContent).toBe("오름차순");
    expect(titles()).toEqual(["Z", "A", "B"]);
    await user.click(sort);
    expect(sort.textContent).toBe("내림차순");
    expect(titles()).toEqual(["Z", "B", "A"]);
    await user.click(sort);
    expect(sort.textContent).toBe("");
  });

  it("⑥ autoBackupEnabled=false + syncStatus='synced' → 인라인 메시지 미표시", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    mockAccountStoreState.syncStatus = "synced";
    renderList();
    expect(screen.queryByText("자동 백업됨")).not.toBeInTheDocument();
  });

  it("⑦ autoBackupEnabled=true + syncStatus='syncing' → '자동 백업 중…' 인라인 메시지 표시", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    mockAccountStoreState.syncStatus = "syncing";
    mockSettingsState.autoBackupEnabled = true;
    renderList();
    expect(screen.getByText("자동 백업 중…")).toBeInTheDocument();
  });

  it("⑧ autoBackupEnabled=true + syncStatus='synced' → '자동 백업됨' 인라인 메시지 표시", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    mockAccountStoreState.syncStatus = "synced";
    mockSettingsState.autoBackupEnabled = true;
    renderList();
    expect(screen.getByText("자동 백업됨")).toBeInTheDocument();
  });

  it("⑨ 볼트 저장 실패는 계정 목록에서 '자동 백업 실패'로 보이지 않는다(전역 저장 실패 배너가 알린다)", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    mockAccountStoreState.syncStatus = "failed";
    mockSettingsState.autoBackupEnabled = true;
    renderList();
    expect(screen.queryByText(/자동 백업 실패/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /다시 시도/ })).not.toBeInTheDocument();
  });

  it("⑧-1 저장은 됐지만 자동 백업이 성공하지 않았으면 '자동 백업됨'을 보이지 않는다", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [];
    mockAccountStoreState.syncStatus = "synced";
    mockSettingsState.autoBackupEnabled = true;
    mockAutoBackupStatusState.status = "failed";
    renderList();
    expect(screen.queryByText("자동 백업됨")).not.toBeInTheDocument();
  });

  it("⑩ 비밀번호 복사 → 누른 버튼만 '복사됨'으로 바뀌고 상태 문구를 알린다", async () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [
      {
        id: 1,
        title: "Example",
        tags: [],
        favorite: false,
        fields: [
          { label: "이메일", type: "text", value: "a@example.com" },
          { label: "비밀번호", type: "password", value: "pw" },
        ],
      },
    ];
    renderList();
    const passwordButton = screen.getByRole("button", { name: "비밀번호 복사" });
    const emailButton = screen.getByRole("button", { name: "이메일 복사" });
    await userEvent.click(passwordButton);
    expect(passwordButton).toHaveAttribute("data-copied", "true");
    expect(passwordButton).toHaveTextContent("복사됨");
    expect(emailButton).not.toHaveAttribute("data-copied");
    expect(screen.getByRole("status")).toHaveTextContent("30초 뒤 클립보드에서 지워집니다");
  });
  it("⑪ 즐겨찾기는 제목 줄이 아니라 아바타 모서리의 배지로 표시된다", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [
      { id: 1, title: "Fav", tags: [], favorite: true, fields: [] },
      { id: 2, title: "Plain", tags: [], favorite: false, fields: [] },
    ];
    renderList();
    const badges = screen.getAllByRole("img", { name: "즐겨찾기" });
    expect(badges).toHaveLength(1);
    expect(badges[0].parentElement).toHaveTextContent("F");
  });

  it("⑫ 계정이 있으면 목록 아래에 큰 '계정 추가' 버튼이 있고, 없으면 빈 상태 버튼만 있다", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [
      { id: 1, title: "A", tags: [], favorite: false, fields: [] },
    ];
    const { unmount } = renderList();
    expect(screen.getByTestId("add-account-inline")).toBeInTheDocument();
    unmount();
    mockAccountStoreState.accounts = [];
    renderList();
    expect(screen.queryByTestId("add-account-inline")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /계정 추가/ })).toHaveLength(1);
  });

  it("⑬ 스크롤 전에는 '맨 위로' 버튼을 보이지 않는다", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [
      { id: 1, title: "A", tags: [], favorite: false, fields: [] },
    ];
    renderList();
    expect(screen.queryByRole("button", { name: "Scroll to top" })).not.toBeInTheDocument();
  });

  it("⑭ 헤더의 검색·정렬 버튼은 하나의 묶음이다", () => {
    mockSessionState.initialized = true;
    renderList();
    const header = screen.getByRole("banner");
    expect(header.children).toHaveLength(2);
    expect(header.lastElementChild).toContainElement(screen.getByRole("button", { name: "Search" }));
    expect(header.lastElementChild).toContainElement(screen.getByRole("button", { name: "Sort" }));
  });

  it("⑮ 태그 필터 칩 클릭 시 aria-pressed로 선택 상태 토글", () => {
    mockSessionState.initialized = true;
    mockAccountStoreState.accounts = [
      {
        id: 1,
        title: "Account A",
        tags: ["work", "personal"],
        fields: [],
        favorite: false,
        websiteUrl: "",
        domain: "",
      },
      {
        id: 2,
        title: "Account B",
        tags: ["work", "shopping"],
        fields: [],
        favorite: false,
        websiteUrl: "",
        domain: "",
      },
    ];
    renderList();

    const workChip = screen.getByTestId("tag-filter-work");
    expect(workChip).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(workChip);
    expect(workChip).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(workChip);
    expect(workChip).toHaveAttribute("aria-pressed", "false");
  });
});

