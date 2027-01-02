import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import AppInfo from "./AppInfo";
import { Capacitor } from "@capacitor/core";
import { APP_VERSION } from "@/constants/appVersion";
import { clearErrorLog, recordError } from "@/errorLog";

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

vi.mock("@/components/BottomTabs", () => ({
  default: () => null,
}));

describe("AppInfo 페이지", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("버전과 개인정보처리방침 보기 버튼을 보여 준다", () => {
    render(
      <MemoryRouter initialEntries={["/settings/about"]}>
        <AppInfo />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "앱 정보" })).toBeInTheDocument();
    expect(screen.getByText(APP_VERSION)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "개인정보처리방침 보기" });
    expect(link).toHaveAttribute("href", "https://chansoo1280.github.io/KIYO/privacy/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveTextContent(/^보기$/);
    expect(screen.getByText("김찬수")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "chansoo1280" })).toHaveAttribute(
      "href",
      "https://github.com/chansoo1280",
    );
    expect(screen.getByRole("link", { name: "chansoo1280@gmail.com" })).toHaveAttribute(
      "href",
      "mailto:chansoo1280@gmail.com",
    );
  });

  it.each(["android", "web"])("%s에서 앱 정보에만 개발 후원 링크와 모금 목적을 표시한다", (platform) => {
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue(platform);
    render(<MemoryRouter><AppInfo /></MemoryRouter>);
    expect(screen.getByText("개발 후원", { exact: true })).toBeVisible();
    expect(screen.getByText("iOS 앱 출시를 위해 후원을 받고 있습니다.", { exact: true })).toBeVisible();
    const link = screen.getByRole("link", { name: "개발 후원하기" });
    expect(link).toHaveTextContent("후원하기");
    expect(link).toHaveAttribute("href", "https://github.com/sponsors/chansoo1280");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("iOS에서는 정책 검토 전 후원 행과 모금 목적을 표시하지 않는다", () => {
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue("ios");
    render(<MemoryRouter><AppInfo /></MemoryRouter>);
    expect(screen.queryByText("개발 후원", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("iOS 앱 출시를 위해 후원을 받고 있습니다.")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "개발 후원하기" })).not.toBeInTheDocument();
  });

  it("오픈소스 라이선스 보기 버튼으로 라이선스 화면에 간다", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/settings/about"]}>
        <Routes>
          <Route path="/settings/about" element={<AppInfo />} />
          <Route path="/settings/about/licenses" element={<p>licenses-page</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "오픈소스 라이선스 보기" }));
    expect(screen.getByText("licenses-page")).toBeInTheDocument();
  });

  it("앱 밖에서 열리는 GitHub와 개인정보처리방침 링크에 외부 링크 아이콘을 붙인다", () => {
    render(
      <MemoryRouter initialEntries={["/settings/about"]}>
        <AppInfo />
      </MemoryRouter>,
    );

    const github = screen.getByRole("link", { name: "chansoo1280" });
    expect(github.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    const privacy = screen.getByRole("link", { name: "개인정보처리방침 보기" });
    expect(privacy.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("오류 기록이 없으면 오류 기록 행을 숨기고, 생기면 맨 아래에 보여 준다", () => {
    render(
      <MemoryRouter initialEntries={["/settings/about"]}>
        <AppInfo />
      </MemoryRouter>,
    );

    expect(screen.queryByRole("button", { name: "오류 기록 보기" })).not.toBeInTheDocument();

    act(() => {
      recordError(new Error("x"), "global");
    });
    const errorLogButton = screen.getByRole("button", { name: "오류 기록 보기" });
    const buttons = screen.getAllByRole("button");
    expect(buttons[buttons.length - 1]).toBe(errorLogButton);

    act(() => {
      clearErrorLog();
    });
    expect(screen.queryByRole("button", { name: "오류 기록 보기" })).not.toBeInTheDocument();
  });
});
