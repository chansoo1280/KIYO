import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHAR_SETS,
  DEFAULT_SYMBOLS,
  PASSWORD_SYMBOLS_STORAGE_KEY,
  generatePassword,
  normalizeSymbols,
  randomInt,
  readSavedSymbols,
  saveSymbols,
  type CharSetOptions,
} from "@/crypto/passwordGenerator";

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

describe("특수문자 목록", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("기본 특수문자는 사이트가 널리 받는 10개다", () => {
    expect(DEFAULT_SYMBOLS).toBe("!@#$%^&*-_");
    expect(CHAR_SETS.symbols).toBe(DEFAULT_SYMBOLS);
  });

  it("영문, 숫자, 공백, ASCII 밖 문자와 중복을 뺀다", () => {
    expect(normalizeSymbols("a!B 2@!한＃\t#~")).toBe("!@#~");
    expect(normalizeSymbols("")).toBe("");
  });

  it("넘긴 특수문자만 쓰고, 적어도 한 글자는 넣는다", () => {
    const options: CharSetOptions = { uppercase: false, lowercase: true, numbers: false, symbols: true };
    for (let i = 0; i < 100; i++) {
      const password = generatePassword(10, options, "!-");
      expect(password).toMatch(/^[a-z!-]{10}$/);
      expect(password).toMatch(/[!-]/);
    }
  });

  it("기본 특수문자 밖의 문자는 기본값으로는 나오지 않는다", () => {
    for (let i = 0; i < 100; i++) {
      expect(generatePassword(32, ALL)).toMatch(/^[A-Za-z0-9!@#$%^&*\-_]{32}$/);
    }
  });

  it("특수문자를 켰는데 쓸 문자가 없으면 빈 문자열", () => {
    expect(generatePassword(16, ALL, "abc 123")).toBe("");
  });

  it("고친 목록을 저장하고 다시 읽는다", () => {
    expect(readSavedSymbols()).toBe(DEFAULT_SYMBOLS);

    saveSymbols("!#");
    expect(localStorage.getItem(PASSWORD_SYMBOLS_STORAGE_KEY)).toBe("!#");
    expect(readSavedSymbols()).toBe("!#");

    saveSymbols("");
    expect(readSavedSymbols()).toBe("!#");

    saveSymbols(DEFAULT_SYMBOLS);
    expect(localStorage.getItem(PASSWORD_SYMBOLS_STORAGE_KEY)).toBeNull();
  });

  it("저장된 값이 쓸 수 없으면 기본값으로 읽는다", () => {
    localStorage.setItem(PASSWORD_SYMBOLS_STORAGE_KEY, "abc");
    expect(readSavedSymbols()).toBe(DEFAULT_SYMBOLS);
  });
});
