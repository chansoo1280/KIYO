import { describe, expect, it } from "vitest";
import { toFrames, toKind, toRoute } from "@/errorLog/sanitize";
import { FileStorageError } from "@/database/fileStorage.error";

const CANARY = "KIYO_CANARY_secret-vault.json";

describe("toKind", () => {
  it("uses the app error code, never the message", () => {
    const err = FileStorageError.fileWriteError(CANARY, new Error(CANARY));
    expect(toKind(err)).toBe("FILE_WRITE_FAILED");
  });

  it("uses the standard error name for plain errors", () => {
    expect(toKind(new TypeError(CANARY))).toBe("TypeError");
    expect(toKind(new DOMException(CANARY, "QuotaExceededError"))).toBe("QuotaExceededError");
  });

  it("uses native plugin error codes", () => {
    expect(toKind({ errorCode: "WRITE_FAILED", message: CANARY })).toBe("WRITE_FAILED");
    expect(toKind({ message: CANARY, data: { errorCode: 10 } })).toBe("CODE_10");
  });

  it("drops codes that do not look like codes", () => {
    expect(toKind({ code: "my bank password" })).toBe("UNKNOWN");
    expect(toKind({ code: "계정이름" })).toBe("UNKNOWN");
    expect(toKind({ code: "A".repeat(80) })).toBe("UNKNOWN");
    expect(toKind({ code: "has.dot" })).toBe("UNKNOWN");
    expect(toKind(CANARY)).toBe("StringThrown");
    expect(toKind(null)).toBe("UNKNOWN");
    expect(toKind(42)).toBe("UNKNOWN");
  });

  it("survives objects whose getters throw", () => {
    const hostile = {
      get code(): string {
        throw new Error(CANARY);
      },
    };
    expect(toKind(hostile)).toBe("UNKNOWN");
  });
});

describe("toFrames", () => {
  it("drops the message line and keeps only file:line:col", () => {
    const err = new Error(CANARY);
    err.stack = [
      `Error: ${CANARY}`,
      `    at saveVault (https://localhost/assets/index-Ab12.js:10:200)`,
      `    at https://localhost/assets/vendor-x.js:3:4`,
      `    at eval (eval at <anonymous> ${CANARY})`,
    ].join("\n");
    expect(toFrames(err)).toEqual(["index-Ab12.js:10:200", "vendor-x.js:3:4"]);
  });

  it("keeps at most five frames", () => {
    const err = new Error("x");
    err.stack = ["Error: x", ...Array.from({ length: 9 }, (_, i) => `    at a (https://h/a.js:${i}:1)`)].join("\n");
    expect(toFrames(err)).toHaveLength(5);
  });

  it("returns nothing without a stack", () => {
    expect(toFrames({})).toEqual([]);
    expect(toFrames("boom")).toEqual([]);
  });

  it("never returns a multi-line message that looks like a frame", () => {
    const err = new Error(`${CANARY}\nfake.js:1:1`);
    err.stack = `Error: ${CANARY}\nfake.js:1:1\n    at f (https://h/real.js:2:3)`;
    const frames = toFrames(err);
    expect(frames.join(" ")).not.toContain(CANARY);
  });
});

describe("toRoute", () => {
  it("replaces ids and drops query and hash", () => {
    expect(toRoute("/accounts/123/edit?q=KIYO_CANARY#x")).toBe("/accounts/:id/edit");
    expect(toRoute("/settings/app-info")).toBe("/settings/app-info");
    expect(toRoute("/")).toBe("/");
    expect(toRoute("/files/My%20Vault.json")).toBe("/files/:id");
  });
});
