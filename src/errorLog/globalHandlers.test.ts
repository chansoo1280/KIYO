import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installGlobalErrorHandlers, resetGlobalErrorHandlersForTest } from "@/errorLog/globalHandlers";
import { readErrorLog } from "@/errorLog/errorLog";

describe("installGlobalErrorHandlers", () => {
  beforeEach(() => {
    localStorage.clear();
    resetGlobalErrorHandlersForTest();
  });

  afterEach(() => {
    resetGlobalErrorHandlersForTest();
  });

  it("records window errors and unhandled rejections", () => {
    const target = new EventTarget() as unknown as Window;
    installGlobalErrorHandlers(target);
    target.dispatchEvent(Object.assign(new Event("error"), { error: new TypeError("secret") }));
    const rejection = Object.assign(new Event("unhandledrejection"), {
      reason: Object.assign(new Error("secret"), { code: "FILE_READ_FAILED" }),
    });
    target.dispatchEvent(rejection);

    const entries = readErrorLog();
    expect(entries.map((e) => `${e.kind}/${e.operation}`).sort()).toEqual([
      "FILE_READ_FAILED/unhandled-rejection",
      "TypeError/global",
    ]);
  });

  it("installs only once", () => {
    const target = new EventTarget() as unknown as Window;
    installGlobalErrorHandlers(target);
    installGlobalErrorHandlers(target);
    target.dispatchEvent(Object.assign(new Event("error"), { error: new TypeError("x") }));
    expect(readErrorLog()[0]?.count).toBe(1);
  });
});
