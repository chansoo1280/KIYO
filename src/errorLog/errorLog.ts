import { APP_VERSION } from "@/constants/appVersion";
import type { ErrorLogEntry, ErrorOperation, ErrorReportEnvironment } from "@/errorLog/types";
import { toFrames, toKind, toRoute } from "@/errorLog/sanitize";

export const ERROR_LOG_STORAGE_KEY = "kiyo_error_log";
export const ERROR_LOG_MAX_ENTRIES = 200;
export const ERROR_LOG_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const IGNORED_KINDS = new Set([
  "INVALID_PIN",
  "PIN_MISMATCH",
  "BACKUP_CREDENTIALS_MISMATCH",
  "EXPORT_CREDENTIALS_MISMATCH",
  "EXPORT_USER_CANCELLED",
  "AbortError",
]);

const OPERATIONS: ReadonlySet<string> = new Set<ErrorOperation>([
  "render",
  "global",
  "unhandled-rejection",
  "vault-save",
  "vault-unlock",
  "vault-create",
  "vault-close",
  "vault-delete",
  "vault-import",
  "account-save",
  "account-delete",
  "template-save",
  "template-delete",
  "form-submit",
  "auto-backup",
  "autofill-sync",
  "autofill-save",
  "passkey",
  "autofill-settings",
  "biometric",
  "error-report",
]);

const KIND_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const FRAME_PATTERN = /^[\w.-]+:\d{1,7}:\d{1,7}$/;
const ROUTE_PATTERN = /^\/(?:[a-z:][a-z-]{0,31}(?:\/[a-z:][a-z-]{0,31})*)?$/;
const VERSION_PATTERN = /^[0-9A-Za-z.+-]{1,32}$/;

const listeners = new Set<() => void>();

function isEntry(value: unknown): value is ErrorLogEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.kind === "string" &&
    KIND_PATTERN.test(entry.kind) &&
    typeof entry.operation === "string" &&
    OPERATIONS.has(entry.operation) &&
    typeof entry.route === "string" &&
    ROUTE_PATTERN.test(entry.route) &&
    Array.isArray(entry.frames) &&
    entry.frames.length <= 5 &&
    entry.frames.every((frame) => typeof frame === "string" && FRAME_PATTERN.test(frame)) &&
    typeof entry.appVersion === "string" &&
    VERSION_PATTERN.test(entry.appVersion) &&
    Number.isFinite(entry.firstAt) &&
    Number.isFinite(entry.lastAt) &&
    Number.isInteger(entry.count) &&
    (entry.count as number) > 0
  );
}

function prune(entries: ErrorLogEntry[], now: number): ErrorLogEntry[] {
  return entries
    .filter((entry) => now - entry.lastAt <= ERROR_LOG_MAX_AGE_MS)
    .sort((a, b) => b.lastAt - a.lastAt)
    .slice(0, ERROR_LOG_MAX_ENTRIES);
}

export function readErrorLog(now: number = Date.now()): ErrorLogEntry[] {
  try {
    const raw = localStorage.getItem(ERROR_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return prune(parsed.filter(isEntry), now);
  } catch {
    return [];
  }
}

function writeErrorLog(entries: ErrorLogEntry[]): void {
  localStorage.setItem(ERROR_LOG_STORAGE_KEY, JSON.stringify(entries));
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      continue;
    }
  }
}

export function subscribeErrorLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function currentPathname(): string {
  try {
    return window.location.pathname;
  } catch {
    return "/";
  }
}

export function recordError(
  err: unknown,
  operation: ErrorOperation,
  now: number = Date.now(),
): void {
  try {
    if (!OPERATIONS.has(operation)) return;
    const kind = toKind(err);
    if (IGNORED_KINDS.has(kind)) return;
    const frames = toFrames(err);
    const route = toRoute(currentPathname());
    const appVersion = VERSION_PATTERN.test(APP_VERSION) ? APP_VERSION : "unknown";
    const entries = readErrorLog(now);
    const existing = entries.find(
      (entry) =>
        entry.kind === kind &&
        entry.operation === operation &&
        entry.route === route &&
        (entry.frames[0] ?? "") === (frames[0] ?? ""),
    );
    if (existing) {
      existing.lastAt = now;
      existing.count += 1;
      existing.appVersion = appVersion;
    } else {
      entries.push({ kind, operation, route, frames, appVersion, firstAt: now, lastAt: now, count: 1 });
    }
    writeErrorLog(prune(entries, now));
    notify();
  } catch {
    return;
  }
}

export function clearErrorLog(): void {
  try {
    localStorage.removeItem(ERROR_LOG_STORAGE_KEY);
  } catch {
    return;
  }
  notify();
}

export function formatReport(entries: ErrorLogEntry[], env: ErrorReportEnvironment): string {
  const header = [
    "KIYO 오류 기록",
    `앱 버전: ${env.appVersion}`,
    `Android: ${env.androidVersion}`,
    `기기: ${env.model}`,
    `WebView: ${env.webViewVersion}`,
    `항목: ${entries.length}`,
  ];
  const body = entries.map((entry) => {
    const lines = [
      `[${new Date(entry.lastAt).toISOString()}] ${entry.kind} (${entry.operation}) x${entry.count}`,
      `  처음: ${new Date(entry.firstAt).toISOString()}  화면: ${entry.route}  버전: ${entry.appVersion}`,
    ];
    if (entry.frames.length > 0) lines.push(`  위치: ${entry.frames.join(" < ")}`);
    return lines.join("\n");
  });
  return [...header, "", ...body].join("\n");
}
