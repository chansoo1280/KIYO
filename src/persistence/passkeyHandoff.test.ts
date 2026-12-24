import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PasskeyOutcome, PasskeyResult } from "@/plugins/kiyopasskey";
import { boundedBridge, resolvePasskeyHandoff } from "./passkeyHandoff";

const stalled = <T>() => new Promise<T>(() => {});
const terminal = () => stalled<"completed" | "rejected">();
const result = (outcome: PasskeyOutcome): PasskeyResult => ({
  accepted: outcome === "completed" || outcome === "rejected", outcome,
});

function bridge() {
  return {
    getRequestOutcome: vi.fn<(options: { id: string }) => Promise<{ outcome: PasskeyOutcome }>>(async () => ({ outcome: "unknown" })),
    cancelRequest: vi.fn<(options: { id: string }) => Promise<PasskeyResult>>(async () => result("unknown")),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("패스키 중계 응답의 종료 확인", () => {
  it("정상 ACK를 받으면 조회와 취소를 추가로 하지 않는다", async () => {
    const native = bridge();
    const send = vi.fn(async () => result("completed"));
    expect(await resolvePasskeyHandoff(native, "req", performance.now() + 120_000, send, terminal())).toBe("completed");
    expect(send).toHaveBeenCalledTimes(1);
    expect(native.getRequestOutcome).not.toHaveBeenCalled();
    expect(native.cancelRequest).not.toHaveBeenCalled();
  });

  it.each(["sync", "UNIMPLEMENTED", "UNAVAILABLE"] as const)(
    "브리지가 실제로 호출되지 않은 %s 오류는 불확정으로 보존하지 않는다",
    async (kind) => {
      const native = bridge();
      const send = vi.fn(() => {
        if (kind === "sync") throw new TypeError("synthetic method missing");
        return Promise.reject(Object.assign(new Error("synthetic unsupported"), { code: kind }));
      });
      expect(await resolvePasskeyHandoff(native, "req", performance.now() + 120_000, send, terminal())).toBe("rejected");
      expect(send).toHaveBeenCalledTimes(1);
      expect(native.getRequestOutcome).not.toHaveBeenCalled();
      expect(native.cancelRequest).not.toHaveBeenCalled();
    },
  );

  it("ACK가 예외여도 Android의 이미 완료된 응답은 보존하며 같은 응답을 다시 보내지 않는다", async () => {
    const native = bridge();
    native.getRequestOutcome.mockResolvedValueOnce({ outcome: "completed" });
    const send = vi.fn(async () => { throw new Error("synthetic disconnected reply"); });
    expect(await resolvePasskeyHandoff(native, "req", performance.now() + 120_000, send, terminal())).toBe("completed");
    expect(send).toHaveBeenCalledTimes(1);
    expect(native.cancelRequest).not.toHaveBeenCalled();
  });

  it("ACK가 오지 않고 네이티브가 이미 거절했다면 응답 대기 제한 뒤 즉시 복구한다", async () => {
    const native = bridge();
    native.getRequestOutcome.mockResolvedValueOnce({ outcome: "rejected" });
    const send = vi.fn(() => stalled<PasskeyResult>());
    const resolved = resolvePasskeyHandoff(native, "req", performance.now() + 120_000, send, terminal());
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await resolved).toBe("rejected");
    expect(send).toHaveBeenCalledTimes(1);
    expect(native.cancelRequest).not.toHaveBeenCalled();
  });

  it("미처리 ACK는 취소를 시도하고 확정된 거절 결과에서만 복구한다", async () => {
    const native = bridge();
    native.getRequestOutcome.mockResolvedValueOnce({ outcome: "pending" });
    native.cancelRequest.mockResolvedValueOnce(result("rejected"));
    const send = vi.fn(async () => result("pending"));
    expect(await resolvePasskeyHandoff(native, "req", performance.now() + 120_000, send, terminal())).toBe("rejected");
    expect(native.cancelRequest).toHaveBeenCalledWith({ id: "req" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("종료가 아직 미정이면 원래 요청 시간까지만 기다리고 다시 한 번 조회할 뿐 반복 조회하지 않는다", async () => {
    const native = bridge();
    native.cancelRequest.mockResolvedValueOnce(result("pending"));
    native.getRequestOutcome
      .mockResolvedValueOnce({ outcome: "pending" })
      .mockResolvedValueOnce({ outcome: "pending" })
      .mockResolvedValueOnce({ outcome: "rejected" });
    const send = vi.fn(async () => result("pending"));
    const resolved = resolvePasskeyHandoff(native, "req", performance.now() + 8_000, send, terminal());
    await vi.advanceTimersByTimeAsync(7_999);
    expect(native.getRequestOutcome).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await resolved).toBe("rejected");
    expect(native.getRequestOutcome).toHaveBeenCalledTimes(3);
    expect(native.cancelRequest).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("브리지의 모든 응답이 사라져도 정해진 제한 뒤 불확정을 돌려주며 쓰기를 무기한 기다리지 않는다", async () => {
    const native = bridge();
    native.getRequestOutcome.mockImplementation(() => stalled());
    native.cancelRequest.mockImplementation(() => stalled());
    const send = vi.fn(() => stalled<PasskeyResult>());
    const resolved = resolvePasskeyHandoff(native, "req", performance.now() + 120_000, send, terminal());
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await resolved).toBe("unknown");
    expect(native.getRequestOutcome).toHaveBeenCalledTimes(2);
    expect(native.cancelRequest).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each(["completed", "rejected"] as const)("전달 ACK가 멈춰도 별도 확정 결과 %s가 오면 즉시 반환한다", async (outcome) => {
    const native = bridge();
    let finish!: (value: "completed" | "rejected") => void;
    const signal = new Promise<"completed" | "rejected">((resolve) => { finish = resolve; });
    const send = vi.fn(() => stalled<PasskeyResult>());
    const resolved = resolvePasskeyHandoff(native, "req", performance.now() + 120_000, send, signal);
    finish(outcome);
    expect(await resolved).toBe(outcome);
    expect(send).toHaveBeenCalledTimes(1);
    expect(native.getRequestOutcome).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("브리지 예외를 사용자 데이터 없이 제한 시간 결과로 처리한다", async () => {
    const value = await boundedBridge(async () => { throw new Error("synthetic private fixture"); });
    expect(value).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
