import { beforeEach, describe, expect, it, vi } from "vitest";

const listeners: Record<string, (event: unknown) => void> = {};
vi.mock("@capacitor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@capacitor/core")>();
  return { ...actual, Capacitor: { ...actual.Capacitor, isNativePlatform: () => true } };
});
vi.mock("@/plugins/kiyosupport", () => ({
  KiyoSupport: {
    addListener: vi.fn(async (name: string, fn: (event: unknown) => void) => {
      listeners[name] = fn;
      return { remove: async () => undefined };
    }),
  },
}));

import { installGlobalErrorHandlers, resetGlobalErrorHandlersForTest } from "@/errorLog/globalHandlers";
import { readErrorLog } from "@/errorLog/errorLog";

describe("native uncaught rejection", () => {
  beforeEach(() => {
    localStorage.clear();
    resetGlobalErrorHandlersForTest();
  });

  it("records rejections reported by the Android WebView console", () => {
    installGlobalErrorHandlers(new EventTarget() as unknown as Window);
    listeners.uncaughtRejection?.({ kind: "TypeError", frame: "index-Ab12.js:42:0" });
    expect(readErrorLog()).toEqual([
      expect.objectContaining({ kind: "TypeError", operation: "unhandled-rejection", frames: ["index-Ab12.js:42:0"] }),
    ]);
  });
});
