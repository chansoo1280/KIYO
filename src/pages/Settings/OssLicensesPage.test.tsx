import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import OssLicensesPage from "./OssLicensesPage";

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

vi.mock("@/components/BottomTabs", () => ({
  default: () => null,
}));

describe("오픈소스 라이선스 페이지", () => {
  it("웹과 Android 라이브러리를 나눠 보여 주고, 누르면 전문을 연다", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/settings/about/licenses"]}>
        <OssLicensesPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "오픈소스 라이선스" })).toBeInTheDocument();
    const web = screen.getByRole("region", { name: "앱 화면 라이브러리" });
    const android = screen.getByRole("region", { name: "Android 라이브러리" });
    expect(within(web).getByText("react")).toBeInTheDocument();
    expect(within(android).getByText("SQLCipher for Android")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "iOS 라이브러리" })).not.toBeInTheDocument();
    expect(within(web).queryByText("@capacitor/ios")).not.toBeInTheDocument();

    const summary = within(web).getByText("dexie").closest("summary");
    expect(summary).not.toBeNull();
    await user.click(summary!);
    const details = summary!.closest("details")!;
    expect(details).toHaveAttribute("open");
    expect(within(details).getByText(/Apache License/)).toBeInTheDocument();
  });
  it("iOS에서 실제 native 제품의 라이선스 전문을 별도 표시한다", async () => {
    const platform = vi.spyOn(Capacitor, "getPlatform").mockReturnValue("ios");
    try {
      const user = userEvent.setup();
      render(<MemoryRouter><OssLicensesPage /></MemoryRouter>);
      const ios = screen.getByRole("region", { name: "iOS 라이브러리" });
      const web = screen.getByRole("region", { name: "앱 화면 라이브러리" });
      expect(within(web).queryByText("@capacitor/ios")).not.toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Android 라이브러리" })).not.toBeInTheDocument();
      expect(within(ios).getByText("Capacitor Swift PM / Cordova")).toBeInTheDocument();
      const entry = within(ios).getByText("IONFilesystemLib");
      const summary = entry.closest("summary")!;
      await user.click(summary);
      expect(summary.closest("details")).toHaveAttribute("open");
      expect(within(summary.closest("details")!).getByText(/Copyright \(c\) 2025 Ionic/)).toBeInTheDocument();
    } finally {
      platform.mockRestore();
    }
  });
});
