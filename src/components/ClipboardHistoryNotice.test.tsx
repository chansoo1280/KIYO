import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClipboardHistoryNotice } from "@/components/ClipboardHistoryNotice";
import { useClipboardNoticeStore } from "@/store/clipboardNoticeStore";

describe("ClipboardHistoryNotice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useClipboardNoticeStore.getState().hide();
  });
  afterEach(() => vi.useRealTimers());

  it("알릴 일이 생기면 보이고 10초 뒤 사라진다", () => {
    render(<ClipboardHistoryNotice />);
    expect(screen.queryByRole("status")).toBeNull();

    act(() => useClipboardNoticeStore.getState().show());
    expect(screen.getByRole("status")).toHaveTextContent("삼성 키보드의 클립보드 기록에는 비밀번호가 남습니다");

    act(() => void vi.advanceTimersByTime(9_999));
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("닫기를 누르면 바로 사라진다", () => {
    render(<ClipboardHistoryNotice />);
    act(() => useClipboardNoticeStore.getState().show());
    fireEvent.click(screen.getByRole("button", { name: "클립보드 안내 닫기" }));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
