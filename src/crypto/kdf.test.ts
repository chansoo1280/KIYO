import { describe, it, expect } from "vitest";
import {
  MAX_KDF_ITERATIONS,
  MIN_KDF_ITERATIONS,
  deriveKeyBytes,
  isAllowedKdfIterations,
} from "./kdf";

describe("isAllowedKdfIterations", () => {
  it.each([
    [MIN_KDF_ITERATIONS, true],
    [MAX_KDF_ITERATIONS, true],
    [600_000, true],
    [MIN_KDF_ITERATIONS - 1, false],
    [MAX_KDF_ITERATIONS + 1, false],
    [100_000.5, false],
    [-600_000, false],
    [Number.NaN, false],
    ["600000", false],
    [null, false],
  ])("%s → %s", (value, expected) => {
    expect(isAllowedKdfIterations(value)).toBe(expected);
  });
});

describe("deriveKeyBytes", () => {
  it("같은 입력은 같은 256비트 키, salt가 다르면 다른 키", async () => {
    const secret = new TextEncoder().encode("secret");
    const salt = new Uint8Array(16).fill(1);
    const a = await deriveKeyBytes(secret, salt, 1000);
    const b = await deriveKeyBytes(secret, salt, 1000);
    const c = await deriveKeyBytes(secret, new Uint8Array(16).fill(2), 1000);
    expect(a).toHaveLength(32);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
});
