import { afterEach, describe, expect, it, vi } from "vitest";
import { CHAR_SETS, generatePassword, randomInt, type CharSetOptions } from "@/crypto/passwordGenerator";

const ALL: CharSetOptions = { uppercase: true, lowercase: true, numbers: true, symbols: true };

function queueRandomValues(values: number[]) {
  const queue = [...values];
  return vi.spyOn(crypto, "getRandomValues").mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
    const target = array as unknown as Uint32Array;
    for (let i = 0; i < target.length; i++) target[i] = queue.shift() ?? 0;
    return array;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("randomInt", () => {
  it("나머지 편향이 생기는 값은 버리고 다시 뽑는다", () => {
    const limit = Math.floor(0x100000000 / 3) * 3;
    const spy = queueRandomValues([limit, 0xffffffff, 7]);

    expect(randomInt(3)).toBe(7 % 3);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it("경계 바로 아래 값은 그대로 쓴다", () => {
    const limit = Math.floor(0x100000000 / 3) * 3;
    queueRandomValues([limit - 1]);

    expect(randomInt(3)).toBe((limit - 1) % 3);
  });

  it("범위 밖 max는 거부한다", () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(1.5)).toThrow(RangeError);
  });
});

describe("generatePassword", () => {
  it("Math.random을 쓰지 않는다", () => {
    const spy = vi.spyOn(Math, "random");

    generatePassword(32, ALL);

    expect(spy).not.toHaveBeenCalled();
  });

  it("요청한 길이로, 켠 문자 종류의 글자만 쓴다", () => {
    const options: CharSetOptions = { uppercase: false, lowercase: true, numbers: true, symbols: false };
    for (let i = 0; i < 50; i++) {
      const password = generatePassword(12, options);
      expect(password).toHaveLength(12);
      expect(password).toMatch(/^[a-z0-9]+$/);
    }
  });

  it("켠 문자 종류마다 적어도 한 글자씩 들어간다", () => {
    for (let i = 0; i < 200; i++) {
      const password = generatePassword(8, ALL);
      for (const set of Object.values(CHAR_SETS)) {
        expect([...password].some((c) => set.includes(c))).toBe(true);
      }
    }
  });

  it("난수가 모두 0이어도 종류마다 다른 자리에 한 글자씩 넣는다", () => {
    queueRandomValues([]);

    const password = generatePassword(4, ALL);

    for (const set of Object.values(CHAR_SETS)) {
      expect([...password].some((c) => set.includes(c))).toBe(true);
    }
  });

  it("아무 종류도 켜지 않으면 빈 문자열", () => {
    expect(generatePassword(16, { uppercase: false, lowercase: false, numbers: false, symbols: false })).toBe("");
  });
});
