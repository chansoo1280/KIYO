import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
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

  it("템플릿이 없으면 빈 상태 문구와 '템플릿 추가' 버튼 표시, 헤더 추가 버튼 없음", () => {
    mockTemplatesState.templates = [];
    mockSessionState.initialized = true;
    renderTemplates();

    expect(screen.getByText("등록된 템플릿이 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "템플릿 추가" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /템플릿 추가/ })).toHaveLength(1);
  });

  it("템플릿이 있으면 목록 아래 '템플릿 추가' 버튼(data-testid=add-template-inline) 존재", () => {
    mockTemplatesState.templates = [
      {
        id: "1",
        name: "로그인",
        icon: "🔐",
        description: "로그인 계정 템플릿",
        fields: [],
      },
    ];
    mockSessionState.initialized = true;
    renderTemplates();

    expect(screen.getByTestId("template-card")).toBeInTheDocument();
    expect(screen.getByTestId("add-template-inline")).toBeInTheDocument();
    expect(screen.getByText("템플릿 추가")).toBeInTheDocument();
  });

  describe("스크롤 위치에 따른 헤더 추가 버튼", () => {
    let trigger: (isIntersecting: boolean) => void;

    beforeEach(() => {
      vi.stubGlobal(
        "IntersectionObserver",
        class {
          constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
            trigger = (isIntersecting) => cb([{ isIntersecting }]);
          }
          observe() {}
          disconnect() {}
        },
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("초기화 전 렌더 후 초기화되어도 큰 버튼이 화면 밖이면 헤더 추가 버튼이 보인다", () => {
      mockTemplatesState.templates = [{ id: "1", name: "로그인", icon: "🔐", fields: [] }];
      mockSessionState.initialized = false;
      const view = renderTemplates();

      mockSessionState.initialized = true;
      view.rerender(
        <MemoryRouter initialEntries={["/templates"]}>
          <TemplateList />
        </MemoryRouter>,
      );

      expect(screen.getAllByRole("button", { name: "템플릿 추가" })).toHaveLength(1);

      act(() => trigger(false));
      expect(screen.getAllByRole("button", { name: "템플릿 추가" })).toHaveLength(2);

      act(() => trigger(true));
      expect(screen.getAllByRole("button", { name: "템플릿 추가" })).toHaveLength(1);
    });
  });
});
