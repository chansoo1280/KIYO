import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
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

const renderTemplates = () =>
  render(
    <MemoryRouter initialEntries={["/templates"]}>
      <TemplateList />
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
});
