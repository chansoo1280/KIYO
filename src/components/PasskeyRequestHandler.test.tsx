import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PasskeyRequestHandler } from "./PasskeyRequestHandler";
import { runBackButtonOverride } from "@/navigation/backButtonOverride";
import type { startPasskeyRequests } from "@/persistence/passkeyRequests";

const service = vi.hoisted(() => ({
  callbacks: null as Parameters<typeof startPasskeyRequests>[0] | null,
  cancel: vi.fn(),
  stop: vi.fn(),
}));
vi.mock("@/persistence/passkeyRequests", () => ({
  startPasskeyRequests: (callbacks: Parameters<typeof startPasskeyRequests>[0]) => {
    service.callbacks = callbacks;
    return { cancel: service.cancel, stop: service.stop };
  },
}));

function Editor() {
  const location = useLocation();
  return (
    <>
      <p data-testid="path">{location.pathname}</p>
      <input aria-label="편집 중인 제목" defaultValue="처음" />
      <PasskeyRequestHandler />
    </>
  );
}

afterEach(() => { vi.clearAllMocks(); service.callbacks = null; });

describe("패스키 처리 안내", () => {
  it("현재 편집 페이지를 옮기거나 입력을 잃지 않고 안내를 표시하고 뒤로 가기로 패스키만 취소한다", () => {
    const result = render(<MemoryRouter initialEntries={["/accounts/72/edit"]}><Editor /></MemoryRouter>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "편집 중인 제목" }), { target: { value: "아직 저장하지 않은 제목" } });
    act(() => service.callbacks!.progress("creating"));
    expect(screen.getByRole("dialog", { name: "패스키 요청" })).toHaveTextContent("패스키를 저장하고 있습니다.");
    expect(screen.getByTestId("path")).toHaveTextContent("/accounts/72/edit");
    expect(screen.getByRole("textbox", { name: "편집 중인 제목" })).toHaveValue("아직 저장하지 않은 제목");
    expect(runBackButtonOverride()).toBe(true);
    expect(service.cancel).toHaveBeenCalledTimes(1);
    act(() => service.callbacks!.progress(null));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "편집 중인 제목" })).toHaveValue("아직 저장하지 않은 제목");
    expect(runBackButtonOverride()).toBe(false);
    result.unmount();
    expect(service.stop).toHaveBeenCalledTimes(1);
  });

  it("잠금 해제가 필요하면 기존 인증 화면으로 가고 처리 실패 원인 안내를 닫을 수 있다", () => {
    render(<MemoryRouter initialEntries={["/"]}><Editor /></MemoryRouter>);
    act(() => {
      service.callbacks!.progress("waiting");
      service.callbacks!.needsAuth();
    });
    expect(screen.getByTestId("path")).toHaveTextContent("/auth");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("볼트 잠금을 풀어 주십시오.");
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(service.cancel).toHaveBeenCalledTimes(1);
    act(() => {
      service.callbacks!.progress(null);
      service.callbacks!.notice("패스키 요청이 취소되었습니다.");
    });
    expect(screen.getByRole("alert")).toHaveTextContent("패스키 요청이 취소되었습니다.");
    fireEvent.click(screen.getByRole("button", { name: "패스키 안내 닫기" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
