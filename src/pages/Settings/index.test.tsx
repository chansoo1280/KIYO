import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Settings from "@/pages/Settings";

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const ROWS: Array<[string, string]> = [
  ["잠금·인증", "/settings/security"],
  ["파일 관리", "/settings/file"],
  ["백업", "/settings/data"],
  ["화면 표시", "/settings/display"],
  ["비밀번호 자동완성", "/settings/autofill"],
  ["사용자 가이드", "/settings/guide"],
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
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
  });

  it("기존 7개 설정 행을 표시한다", () => {
    renderSettings();

    const nav = screen.getByRole("navigation", { name: "설정 목록" });
    const links = Array.from(nav.querySelectorAll("a"));
    expect(links.map((link) => link.textContent)).toEqual(ROWS.map(([label]) => label));
  });

  it.each(["android", "web", "ios"])("%s에서 개발 후원은 설정 목록에 직접 노출되지 않는다", (platform) => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue(platform);
    renderSettings();
    expect(screen.queryByText("개발 후원", { exact: true })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "앱 정보" })).toBeVisible();
  });

  it("Android에서는 자동완성 행에 지원 안내가 없다", () => {
    renderSettings();

    const link = screen.getByRole("link", { name: "비밀번호 자동완성" });
    expect(link).not.toHaveAccessibleDescription();
    expect(screen.queryByText("Android에서만 사용 가능")).toBeNull();
  });

  it("Android가 아니면 자동완성 행에 'Android에서만 사용 가능'을 보이고 이름은 그대로다", () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue("web");
    renderSettings();

    const link = screen.getByRole("link", { name: "비밀번호 자동완성" });
    expect(link).toHaveAttribute("href", "/settings/autofill");
    expect(link).toHaveAccessibleDescription("Android에서만 사용 가능");
    expect(screen.getAllByText("Android에서만 사용 가능")).toHaveLength(1);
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

    fireEvent.click(screen.getByRole("link", { name: "파일 관리" }));

    expect(screen.getByTestId("detail-route")).toBeInTheDocument();
  });

  it("PageHeader 제목은 '설정'이다", () => {
    renderSettings();

    expect(screen.getByRole("heading", { level: 1, name: "설정" })).toBeInTheDocument();
  });
});
