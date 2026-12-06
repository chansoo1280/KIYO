import { describe, it, expect } from "vitest";
import type { Account } from "./account";
import { isAutofillEnabled, toStoredAutofillEnabled, selectAutofillSyncAccounts } from "./account";

describe("isAutofillEnabled", () => {
  it("값이 없으면 true", () => {
    expect(isAutofillEnabled({})).toBe(true);
  });
  it("true면 true", () => {
    expect(isAutofillEnabled({ autofillEnabled: true })).toBe(true);
  });
  it("false면 false", () => {
    expect(isAutofillEnabled({ autofillEnabled: false })).toBe(false);
  });
});

describe("toStoredAutofillEnabled", () => {
  it("true면 undefined", () => {
    expect(toStoredAutofillEnabled(true)).toBeUndefined();
  });
  it("false면 false", () => {
    expect(toStoredAutofillEnabled(false)).toBe(false);
  });
});

describe("selectAutofillSyncAccounts", () => {
  it("false인 계정만 빼고 순서를 유지한다", () => {
    const accounts = [
      { id: 1, autofillEnabled: true },
      { id: 2, autofillEnabled: false },
      { id: 3 },
      { id: 4, autofillEnabled: false },
      { id: 5, autofillEnabled: true },
    ] as Account[];
    const result = selectAutofillSyncAccounts(accounts);
    expect(result.map((a) => a.id)).toEqual([1, 3, 5]);
  });
});
