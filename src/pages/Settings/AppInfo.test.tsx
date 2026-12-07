import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppInfo from "./AppInfo";
import { APP_VERSION } from "@/constants/appVersion";

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

vi.mock("@/components/BottomTabs", () => ({
  default: () => null,
}));

describe("AppInfo 페이지", () => {
  it("버전과 개인정보처리방침 링크를 보여 준다", () => {
    render(
      <MemoryRouter initialEntries={["/settings/about"]}>
        <AppInfo />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "앱 정보" })).toBeInTheDocument();
    expect(screen.getByText(APP_VERSION)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /privacy/ });
    expect(link).toHaveAttribute("href", "https://chansoo1280.github.io/KIYO/privacy/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});
