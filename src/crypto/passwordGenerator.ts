export const DEFAULT_SYMBOLS = "!@#$%^&*-_";

export const CHAR_SETS = {
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  numbers: "0123456789",
  symbols: DEFAULT_SYMBOLS,
} as const;

export type CharSetKey = keyof typeof CHAR_SETS;
export type CharSetOptions = Record<CharSetKey, boolean>;

const UINT32_RANGE = 0x100000000;

export function randomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0 || max > UINT32_RANGE) {
    throw new RangeError(`randomInt: invalid max ${max}`);
  }
  const limit = Math.floor(UINT32_RANGE / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

export function normalizeSymbols(input: string): string {
  const seen = new Set<string>();
  for (const char of input) {
    if (/^[!-~]$/.test(char) && !/^[A-Za-z0-9]$/.test(char)) seen.add(char);
  }
  return [...seen].join("");
}

export function generatePassword(
  length: number,
  charSets: CharSetOptions,
  symbols: string = DEFAULT_SYMBOLS,
): string {
  const sets = (Object.keys(CHAR_SETS) as CharSetKey[])
    .filter((key) => charSets[key])
    .map((key) => (key === "symbols" ? normalizeSymbols(symbols) : CHAR_SETS[key]));
  if (sets.some((set) => set.length === 0)) return "";
  if (sets.length === 0 || length <= 0) return "";

  const pool = sets.join("");
  const chars = Array.from({ length }, () => pool[randomInt(pool.length)]);

  if (length >= sets.length) {
    const positions = Array.from({ length }, (_, i) => i);
    for (let i = positions.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }
    sets.forEach((set, index) => {
      chars[positions[index]] = set[randomInt(set.length)];
    });
  }

  return chars.join("");
}

export const PASSWORD_SYMBOLS_STORAGE_KEY = "kiyo_password_symbols";

export function readSavedSymbols(): string {
  try {
    const saved = normalizeSymbols(localStorage.getItem(PASSWORD_SYMBOLS_STORAGE_KEY) ?? "");
    return saved || DEFAULT_SYMBOLS;
  } catch {
    return DEFAULT_SYMBOLS;
  }
}

export function saveSymbols(symbols: string): void {
  const normalized = normalizeSymbols(symbols);
  try {
    if (normalized === DEFAULT_SYMBOLS) {
      localStorage.removeItem(PASSWORD_SYMBOLS_STORAGE_KEY);
    } else if (normalized) {
      localStorage.setItem(PASSWORD_SYMBOLS_STORAGE_KEY, normalized);
    }
  } catch {
    return;
  }
}
