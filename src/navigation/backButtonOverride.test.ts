import { describe, it, expect, afterEach } from "vitest";
import {
  runBackButtonOverride,
  setBackButtonOverride,
} from "@/navigation/backButtonOverride";

afterEach(() => {
  setBackButtonOverride(null);
});

describe("backButtonOverride", () => {
  it("등록 전에는 false", () => {
    expect(runBackButtonOverride()).toBe(false);
  });

  it("등록한 함수가 true를 돌려주면 true", () => {
    setBackButtonOverride(() => true);
    expect(runBackButtonOverride()).toBe(true);
  });

  it("null로 되돌리면 false", () => {
    setBackButtonOverride(() => true);
    setBackButtonOverride(null);
    expect(runBackButtonOverride()).toBe(false);
  });
});
