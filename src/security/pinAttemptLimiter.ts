export const PIN_ATTEMPTS_STORAGE_KEY = "kiyo-pin-attempts";
export const PIN_FREE_ATTEMPTS = 5;
export const PIN_LOCK_BASE_MS = 30_000;
export const PIN_LOCK_MAX_MS = 15 * 60_000;

interface PinAttemptState {
  failures: number;
  lockedUntil: number;
}

const EMPTY_STATE: PinAttemptState = { failures: 0, lockedUntil: 0 };

function readState(): PinAttemptState {
  try {
    const raw = localStorage.getItem(PIN_ATTEMPTS_STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<PinAttemptState>;
    const failures = Number.isInteger(parsed.failures) && (parsed.failures as number) > 0 ? (parsed.failures as number) : 0;
    const lockedUntil = typeof parsed.lockedUntil === "number" && Number.isFinite(parsed.lockedUntil) ? parsed.lockedUntil : 0;
    return { failures, lockedUntil };
  } catch {
    return EMPTY_STATE;
  }
}

function writeState(state: PinAttemptState): void {
  try {
    localStorage.setItem(PIN_ATTEMPTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    return;
  }
}

export function pinLockDurationMs(failures: number): number {
  if (failures < PIN_FREE_ATTEMPTS) return 0;
  const doublings = failures - PIN_FREE_ATTEMPTS;
  if (doublings >= 10) return PIN_LOCK_MAX_MS;
  return Math.min(PIN_LOCK_BASE_MS * 2 ** doublings, PIN_LOCK_MAX_MS);
}

export function getPinLockRemainingMs(now: number = Date.now()): number {
  const { failures, lockedUntil } = readState();
  if (lockedUntil <= now) return 0;
  const longest = pinLockDurationMs(failures);
  if (lockedUntil - now > longest) {
    const clamped = now + longest;
    writeState({ failures, lockedUntil: clamped });
    return longest;
  }
  return lockedUntil - now;
}

export function recordPinFailure(now: number = Date.now()): number {
  const failures = readState().failures + 1;
  const duration = pinLockDurationMs(failures);
  writeState({ failures, lockedUntil: duration > 0 ? now + duration : 0 });
  return duration;
}

export function resetPinAttempts(): void {
  try {
    localStorage.removeItem(PIN_ATTEMPTS_STORAGE_KEY);
  } catch {
    return;
  }
}
