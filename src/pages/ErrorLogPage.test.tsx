import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const sendReport = vi.fn();
const getEnvironment = vi.fn();
vi.mock("@/plugins/kiyosupport", () => ({
  KiyoSupport: {
    sendReport: (...args: unknown[]) => sendReport(...args),
    getEnvironment: () => getEnvironment(),
  },
}));

import ErrorLogPage from "@/pages/ErrorLogPage";
import { formatReport, readErrorLog, recordError } from "@/errorLog";
import { DEVELOPER_EMAIL } from "@/constants/contact";
import { APP_VERSION } from "@/constants/appVersion";

const ENV = { androidVersion: "14", model: "Google Pixel 8", webViewVersion: "120.0.1" };

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/error-log"]}>
      <ErrorLogPage />
    </MemoryRouter>,
  );
}

describe("ErrorLogPage", () => {
  beforeEach(() => {
    localStorage.clear();
    sendReport.mockReset().mockResolvedValue({ method: "mail" });
    getEnvironment.mockReset().mockResolvedValue(ENV);
  });

  it("기록이 없으면 빈 상태를 보이고 버튼을 막는다", async () => {
    renderPage();
    expect(screen.getByText("기록된 오류가 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "메일로 보내기" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "기록 지우기" })).toBeDisabled();
    await waitFor(() => expect(getEnvironment).toHaveBeenCalled());
  });

  it("보이는 내용과 보내는 본문이 같다", async () => {
    recordError(new TypeError("x"), "vault-save");
    renderPage();
    await waitFor(() => expect(screen.getByTestId("error-log-report")).toHaveTextContent("Google Pixel 8"));
    const shown = screen.getByTestId("error-log-report").textContent;
    expect(shown).toBe(formatReport(readErrorLog(), { appVersion: APP_VERSION, ...ENV }));

    fireEvent.click(screen.getByRole("button", { name: "메일로 보내기" }));
    await waitFor(() => expect(sendReport).toHaveBeenCalledTimes(1));
    expect(sendReport).toHaveBeenCalledWith({
      to: DEVELOPER_EMAIL,
      subject: `KIYO 오류 기록 ${APP_VERSION}`,
      body: shown,
    });
  });

  it("기기 정보에서 이상한 문자를 걸러 낸다", async () => {
    getEnvironment.mockResolvedValue({ androidVersion: "14\n주입", model: 5, webViewVersion: "" });
    recordError(new TypeError("x"), "global");
    renderPage();
    await waitFor(() => expect(screen.getByTestId("error-log-report")).toHaveTextContent("Android: 14"));
    const shown = screen.getByTestId("error-log-report").textContent ?? "";
    expect(shown).not.toContain("주입");
    expect(shown).toContain("기기: unknown");
    expect(shown).toContain("WebView: unknown");
  });

  it("보낼 앱이 없으면 안내한다", async () => {
    sendReport.mockRejectedValue(Object.assign(new Error("none"), { code: "NO_APP" }));
    recordError(new TypeError("x"), "global");
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "메일로 보내기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("메일을 보낼 앱을 찾지 못했습니다.");
  });

  it("확인한 뒤에만 기록을 지운다", async () => {
    recordError(new TypeError("x"), "global");
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "기록 지우기" }));
    expect(readErrorLog()).toHaveLength(1);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "지우기" }));
    });
    expect(readErrorLog()).toEqual([]);
    expect(screen.getByText("기록된 오류가 없습니다.")).toBeInTheDocument();
  });

  it("다른 곳에서 새 오류가 기록되면 화면이 바뀐다", async () => {
    renderPage();
    expect(screen.getByText("기록된 오류가 없습니다.")).toBeInTheDocument();
    act(() => recordError(new RangeError("x"), "global"));
    expect(screen.getByTestId("error-log-report")).toHaveTextContent("RangeError");
  });
});
