import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Settings from "@/pages/Settings";

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const ROWS: Array<[string, string]> = [
  ["보안", "/settings/security"],
  ["파일", "/settings/file"],
  ["데이터", "/settings/data"],
  ["화면", "/settings/display"],
  ["자동완성", "/settings/autofill"],
  ["앱 정보", "/settings/about"],
];

const renderSettings = () =>
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <Routes>
        <Route path="/settings" element={<Settings />} />
        <Route path="/settings/:section" element={<p data-testid="detail-route">detail</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("Settings 목록 페이지", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("6개 설정 행만 링크로 표시된다", () => {
    renderSettings();

    const nav = screen.getByRole("navigation", { name: "설정 목록" });
    const links = Array.from(nav.querySelectorAll("a"));
    expect(links.map((link) => link.textContent)).toEqual(ROWS.map(([label]) => label));
  });

  it("각 행은 해당 상세 경로를 가리키고 버튼을 중첩하지 않는다", () => {
    renderSettings();

    for (const [label, href] of ROWS) {
      const link = screen.getByRole("link", { name: label });
      expect(link).toHaveAttribute("href", href);
      expect(link.querySelector("button")).toBeNull();
    }
  });

  it("행을 누르면 상세 페이지로 이동한다", () => {
    renderSettings();

    fireEvent.click(screen.getByRole("link", { name: "파일" }));

    expect(screen.getByTestId("detail-route")).toBeInTheDocument();
  });

  it("PageHeader 제목은 '설정'이다", () => {
    renderSettings();

    expect(screen.getByRole("heading", { level: 1, name: "설정" })).toBeInTheDocument();
  });
});
