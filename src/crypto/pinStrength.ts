import { ZxcvbnFactory } from "@zxcvbn-ts/core";

const zxcvbn = new ZxcvbnFactory();

export type PinStrengthScore = 0 | 1 | 2 | 3 | 4;
export const MIN_PIN_LENGTH = 4;
export const MAX_PIN_LENGTH = 20;

export function assessPinStrength(pin: string): PinStrengthScore | null {
  if (pin.length > MAX_PIN_LENGTH) return null;
  return zxcvbn.check(pin).score as PinStrengthScore;
}

export const STRENGTH_LABELS: Record<PinStrengthScore, string> = {
  0: "매우 약함",
  1: "약함",
  2: "보통",
  3: "강함",
  4: "매우 강함",
};

// Stryker disable all: 화면 색상 값은 테스트가 아니라 화면 검토로 확인
export const STRENGTH_COLORS: Record<PinStrengthScore, string> = {
  0: "var(--color-error)",
  1: "var(--color-warning)",
  2: "var(--color-warning)",
  3: "var(--color-accent)",
  4: "var(--color-success)",
};
// Stryker restore all
export function assessPasswordStrength(password: string): PinStrengthScore {
  if (!password) return 0;
  return zxcvbn.check(password.slice(0, 100)).score as PinStrengthScore;
}
