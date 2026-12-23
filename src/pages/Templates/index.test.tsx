import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import TemplateList from "@/pages/Templates";

const mockTemplatesState = {
  templates: [] as Array<{ id: string; name: string; icon: string; description?: string; fields: unknown[] }>,
};

vi.mock("@/store/templateStore", () => ({
  useTemplateStore: (selector: (state: typeof mockTemplatesState) => unknown) =>
    selector(mockTemplatesState),
}));

const mockSessionState = {
  initialized: false,
};

vi.mock("@/store/sessionStore", () => ({
  useSessionStore: (selector: (state: typeof mockSessionState) => unknown) =>
    selector(mockSessionState),
}));

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const EditProbe = () => <p>편집 화면 {useParams().id}</p>;

const renderTemplates = () =>
  render(
    <MemoryRouter initialEntries={["/templates"]}>
      <Routes>
        <Route path="/templates" element={<TemplateList />} />
        <Route path="/templates/:id/edit" element={<EditProbe />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Templates index", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("템플릿이 없으면 빈 상태 문구와 헤더 추가 버튼만 표시", () => {
    mockTemplatesState.templates = [];
    mockSessionState.initialized = true;
    renderTemplates();

    expect(screen.getByText("등록된 템플릿이 없습니다.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "템플릿 추가" })).toHaveLength(1);
  });

  it("템플릿이 있어도 헤더 추가 버튼 하나만 항상 표시, 큰 추가 버튼 없음", () => {
    mockTemplatesState.templates = [
      { id: "1", name: "로그인", icon: "🔐", description: "로그인 계정 템플릿", fields: [] },
    ];
    mockSessionState.initialized = true;
    renderTemplates();

    expect(screen.getByTestId("template-card")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "템플릿 추가" })).toHaveLength(1);
    expect(screen.queryByTestId("add-template-inline")).not.toBeInTheDocument();
  });

  it("카드의 이름이나 설명 부분을 눌러도 그 템플릿의 편집 화면으로 이동", async () => {
    mockTemplatesState.templates = [
      { id: "1", name: "로그인", icon: "🔐", description: "로그인 계정 템플릿", fields: [] },
      { id: "2", name: "API 키", icon: "🔑", description: "키 보관용", fields: [] },
    ];
    mockSessionState.initialized = true;
    renderTemplates();

    await userEvent.click(screen.getByText("키 보관용"));

    expect(screen.getByText("편집 화면 2")).toBeInTheDocument();
  });

  it("카드마다 버튼은 하나이고 키보드로 열 수 있음", async () => {
    mockTemplatesState.templates = [
      { id: "1", name: "로그인", icon: "🔐", description: "로그인 계정 템플릿", fields: [] },
    ];
    mockSessionState.initialized = true;
    renderTemplates();

    const button = within(screen.getByTestId("template-card")).getByRole("button", { name: /로그인.*수정/ });
    button.focus();
    await userEvent.keyboard("{Enter}");

    expect(screen.getByText("편집 화면 1")).toBeInTheDocument();
  });
});
