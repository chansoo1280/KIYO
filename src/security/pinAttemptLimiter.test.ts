import { describe, it, expect, beforeEach } from "vitest";
import {
  PIN_ATTEMPTS_STORAGE_KEY,
  PIN_LOCK_MAX_MS,
  getPinLockRemainingMs,
  pinLockDurationMs,
  recordPinFailure,
  resetPinAttempts,
} from "./pinAttemptLimiter";

describe("pinAttemptLimiter", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("4번까지는 기다리지 않는다", () => {
    for (let i = 0; i < 4; i += 1) {
      expect(recordPinFailure(1_000)).toBe(0);
    }
    expect(getPinLockRemainingMs(1_000)).toBe(0);
  });

  it("5번째 실패부터 30초, 이후 두 배씩 늘고 15분에서 멈춘다", () => {
    expect(pinLockDurationMs(5)).toBe(30_000);
    expect(pinLockDurationMs(6)).toBe(60_000);
    expect(pinLockDurationMs(7)).toBe(120_000);
    expect(pinLockDurationMs(10)).toBe(PIN_LOCK_MAX_MS);
    expect(pinLockDurationMs(100)).toBe(PIN_LOCK_MAX_MS);
  });

  it("대기 중에는 남은 시간을 돌려주고 지나면 0이 된다", () => {
    for (let i = 0; i < 5; i += 1) recordPinFailure(0);
    expect(getPinLockRemainingMs(10_000)).toBe(20_000);
    expect(getPinLockRemainingMs(30_000)).toBe(0);
  });

  it("앱을 다시 켜도(저장값) 실패 횟수가 이어진다", () => {
    for (let i = 0; i < 5; i += 1) recordPinFailure(0);
    expect(recordPinFailure(40_000)).toBe(60_000);
  });

  it("성공하면 초기화한다", () => {
    for (let i = 0; i < 6; i += 1) recordPinFailure(0);
    resetPinAttempts();
    expect(getPinLockRemainingMs(0)).toBe(0);
    expect(recordPinFailure(0)).toBe(0);
  });

  it("시계를 되돌려도 최대 대기 시간을 넘지 않는다", () => {
    for (let i = 0; i < 5; i += 1) recordPinFailure(1_000_000_000);
    expect(getPinLockRemainingMs(0)).toBe(30_000);
  });

  it("저장값이 깨져 있으면 처음 상태로 본다", () => {
    localStorage.setItem(PIN_ATTEMPTS_STORAGE_KEY, "{not json");
    expect(getPinLockRemainingMs(0)).toBe(0);
    expect(recordPinFailure(0)).toBe(0);
  });
});
