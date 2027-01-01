import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

const copyMock = vi.fn();
vi.mock("@/plugins/kiyoclipboard", () => ({
  KiyoClipboard: { copy: (...args: unknown[]) => copyMock(...args), clear: vi.fn() },
}));

import { useClipboardNoticeStore } from "@/store/clipboardNoticeStore";
import { useClipboard, CLIPBOARD_CLEAR_SECONDS } from "./useClipboard";

describe("useClipboard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    copyMock.mockReset();
    copyMock.mockResolvedValue({ keyboardKeepsHistory: false });
    useClipboardNoticeStore.getState().hide();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("민감 표시와 자동 삭제 시간을 담아 플러그인으로 복사한다", async () => {
    const { result } = renderHook(() => useClipboard());
    let ok = false;
    await act(async () => {
      ok = await result.current.copy("secret");
    });
    expect(ok).toBe(true);
    expect(copyMock).toHaveBeenCalledWith({
      text: "secret",
      sensitive: true,
      clearAfterSeconds: CLIPBOARD_CLEAR_SECONDS,
    });
    expect(result.current.copied).toBe(true);
    expect(result.current.remainingTime).toBe(CLIPBOARD_CLEAR_SECONDS);

    act(() => {
      vi.advanceTimersByTime(CLIPBOARD_CLEAR_SECONDS * 1000);
    });
    expect(result.current.copied).toBe(false);
    expect(result.current.remainingTime).toBe(0);
  });

  it("남은 시간을 표시하지 않는 복사 동작은 매초 다시 렌더링하지 않으면서 만료된다", async () => {
    const renders = vi.fn();
    const { result } = renderHook(() => {
      renders();
      return useClipboard({ trackRemainingTime: false });
    });
    await act(async () => { await result.current.copy("synthetic"); });
    expect(result.current.copied).toBe(true);
    renders.mockClear();
    for (let second = 1; second < CLIPBOARD_CLEAR_SECONDS; second++) {
      act(() => { vi.advanceTimersByTime(1000); });
    }
    expect(renders).not.toHaveBeenCalled();
    expect(result.current.copied).toBe(true);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.copied).toBe(false);
    expect(renders).toHaveBeenCalledTimes(1);
    expect(copyMock).toHaveBeenCalledWith({
      text: "synthetic", sensitive: true, clearAfterSeconds: CLIPBOARD_CLEAR_SECONDS,
    });
  });

  it.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
  ])("비밀번호=%s, 기록이 남는 키보드=%s이면 안내 표시=%s", async (secret, keyboardKeepsHistory, shown) => {
    copyMock.mockResolvedValue({ keyboardKeepsHistory });
    const { result } = renderHook(() => useClipboard());
    await act(async () => {
      await result.current.copy("value", { secret });
    });
    expect(useClipboardNoticeStore.getState().shownAt !== null).toBe(shown);
  });

  it("복사 실패 시 false를 돌려준다", async () => {
    copyMock.mockRejectedValue(new Error("denied"));
    const { result } = renderHook(() => useClipboard());
    let ok = true;
    await act(async () => {
      ok = await result.current.copy("secret");
    });
    expect(ok).toBe(false);
    expect(result.current.copied).toBe(false);
  });
});
