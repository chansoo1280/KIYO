import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ERROR_LOG_MAX_AGE_MS,
  ERROR_LOG_MAX_ENTRIES,
  ERROR_LOG_STORAGE_KEY,
  clearErrorLog,
  formatReport,
  readErrorLog,
  recordError,
  subscribeErrorLog,
} from "@/errorLog/errorLog";
import { FileStorageError } from "@/database/fileStorage.error";

const CANARY = "KIYO_CANARY_9f3a";
const ENV = { appVersion: "1.0.0", androidVersion: "14", model: "Pixel 8", webViewVersion: "120.0" };

function errorAt(file: string, line: number): Error {
  const err = new Error(CANARY);
  err.stack = `Error: ${CANARY}\n    at f (https://localhost/assets/${file}:${line}:1)`;
  return err;
}

describe("errorLog", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("records an entry with allow-listed fields only", () => {
    recordError(FileStorageError.fileWriteError(`${CANARY}.json`, new Error(CANARY)), "vault-save", 1000);
    const [entry] = readErrorLog(1000);
    expect(entry).toMatchObject({ kind: "FILE_WRITE_FAILED", operation: "vault-save", count: 1, firstAt: 1000 });
    expect(Object.keys(entry!).sort()).toEqual(
      ["appVersion", "count", "firstAt", "frames", "kind", "lastAt", "operation", "route"].sort(),
    );
    expect(localStorage.getItem(ERROR_LOG_STORAGE_KEY)).not.toContain(CANARY);
  });

  it("groups the same error and counts it", () => {
    for (let i = 0; i < 1000; i++) recordError(errorAt("a.js", 1), "global", 1000 + i);
    const entries = readErrorLog(5000);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ count: 1000, firstAt: 1000, lastAt: 1999 });
  });

  it("keeps separate entries for different locations", () => {
    recordError(errorAt("a.js", 1), "global", 1000);
    recordError(errorAt("a.js", 2), "global", 1000);
    expect(readErrorLog(1000)).toHaveLength(2);
  });

  it("keeps at most the newest entries", () => {
    for (let i = 0; i <= ERROR_LOG_MAX_ENTRIES; i++) recordError(errorAt("a.js", i + 1), "global", 1000 + i);
    const entries = readErrorLog(5000);
    expect(entries).toHaveLength(ERROR_LOG_MAX_ENTRIES);
    expect(entries.some((e) => e.frames[0] === "a.js:1:1")).toBe(false);
  });

  it("drops entries older than 30 days", () => {
    recordError(errorAt("a.js", 1), "global", 0);
    recordError(errorAt("a.js", 2), "global", ERROR_LOG_MAX_AGE_MS);
    const entries = readErrorLog(ERROR_LOG_MAX_AGE_MS + 1);
    expect(entries.map((e) => e.frames[0])).toEqual(["a.js:2:1"]);
  });

  it("ignores wrong PIN and user cancellation", () => {
    recordError(FileStorageError.pinMismatch(), "vault-unlock");
    recordError(FileStorageError.invalidPin(), "vault-unlock");
    recordError({ code: "EXPORT_USER_CANCELLED" }, "form-submit");
    expect(readErrorLog()).toEqual([]);
  });

  it("never throws when storage fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(() => recordError(new Error("x"), "global")).not.toThrow();
  });

  it("ignores corrupted or foreign stored data", () => {
    localStorage.setItem(ERROR_LOG_STORAGE_KEY, "{not json");
    expect(readErrorLog()).toEqual([]);
    localStorage.setItem(
      ERROR_LOG_STORAGE_KEY,
      JSON.stringify([
        { kind: CANARY + " x", operation: "global", route: "/", frames: [], appVersion: "1", firstAt: 1, lastAt: 1, count: 1 },
        { kind: "TypeError", operation: "not-an-op", route: "/", frames: [], appVersion: "1", firstAt: 1, lastAt: 1, count: 1 },
        { kind: "TypeError", operation: "global", route: "/", frames: [CANARY], appVersion: "1", firstAt: 1, lastAt: 1, count: 1 },
        { kind: "TypeError", operation: "global", route: "/", frames: [], appVersion: "1", firstAt: 1, lastAt: 1, count: 1 },
      ]),
    );
    expect(readErrorLog(2)).toHaveLength(1);
  });

  it("clears the log and notifies listeners", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeErrorLog(listener);
    recordError(new Error("x"), "global");
    clearErrorLog();
    expect(readErrorLog()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it("formats a report with environment and entries", () => {
    recordError(errorAt("a.js", 3), "vault-save", Date.UTC(2026, 11, 13));
    const report = formatReport(readErrorLog(Date.UTC(2026, 11, 13)), ENV);
    expect(report).toContain("앱 버전: 1.0.0");
    expect(report).toContain("Android: 14");
    expect(report).toContain("Error (vault-save) x1");
    expect(report).toContain("a.js:3:1");
    expect(report).not.toContain(CANARY);
  });
});
