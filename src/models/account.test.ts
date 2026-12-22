import { describe, it, expect } from "vitest";
import { isAutofillEnabled, toStoredAutofillEnabled } from "./account";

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
