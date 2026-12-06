import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Settings from "@/pages/Settings";

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const renderSettings = () =>
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <Settings />
    </MemoryRouter>,
  );

describe("Settings 목록 페이지", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("6개 설정 행이 모두 표시된다", () => {
    renderSettings();

    const rows = [
      "보안",
      "파일",
      "데이터",
      "화면",
      "자동완성",
      "앱 정보",
    ];
    for (const label of rows) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
  });

  it("각 행은 해당 경로의 링크와 연결되어 있다", () => {
    renderSettings();

    const cases: Array<[string, string]> = [
      ["보안", "/settings/security"],
      ["파일", "/settings/file"],
      ["데이터", "/settings/data"],
      ["화면", "/settings/display"],
      ["자동완성", "/settings/autofill"],
      ["앱 정보", "/settings/about"],
    ];

    for (const [label, href] of cases) {
      const button = screen.getByRole("button", { name: label });
      const link = button.closest("a");
      expect(link).not.toBeNull();
      expect(link).toHaveAttribute("href", href);
    }
  });

  it("PageHeader 제목은 '설정'이다", () => {
    renderSettings();
    expect(screen.getByRole("heading", { level: 1, name: "설정" })).toBeInTheDocument();
  });
});
