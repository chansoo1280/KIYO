export const CHAR_SETS = {
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  numbers: "0123456789",
  symbols: "!@#$%^&*()_+-=[]{}|;:,.<>?",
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

export function generatePassword(length: number, charSets: CharSetOptions): string {
  const sets = (Object.keys(CHAR_SETS) as CharSetKey[])
    .filter((key) => charSets[key])
    .map((key) => CHAR_SETS[key]);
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
