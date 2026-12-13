import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import AppInfo from "./AppInfo";
import { APP_VERSION } from "@/constants/appVersion";

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

vi.mock("@/components/BottomTabs", () => ({
  default: () => null,
}));

describe("AppInfo 페이지", () => {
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
});
