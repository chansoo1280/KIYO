import { describe, it, expect, beforeEach } from "vitest";
import {
  consumePendingRoute,
  peekPendingRoute,
  routeFromDeepLink,
  setPendingRoute,
} from "./pendingRoute";

describe("pendingRoute", () => {
  beforeEach(() => {
    consumePendingRoute("/");
  });

  it("보관된 경로가 없으면 fallback을 돌려준다", () => {
    expect(consumePendingRoute("/accounts")).toBe("/accounts");
  });

  it("보관된 경로를 한 번만 돌려준다", () => {
    setPendingRoute("/settings");
    expect(peekPendingRoute()).toBe("/settings");
    expect(consumePendingRoute("/accounts")).toBe("/settings");
    expect(consumePendingRoute("/accounts")).toBe("/accounts");
  });
});

describe("routeFromDeepLink", () => {
  it("kiyo://settings → /settings", () => {
    expect(routeFromDeepLink("kiyo://settings")).toBe("/settings");
  });

  it("kiyo://settings/autofill → /settings/autofill", () => {
    expect(routeFromDeepLink("kiyo://settings/autofill")).toBe("/settings/autofill");
  });

  it("모르는 대상이나 다른 스킴은 null", () => {
    expect(routeFromDeepLink("kiyo://unknown")).toBeNull();
    expect(routeFromDeepLink("kiyo://settings/unknown")).toBeNull();
    expect(routeFromDeepLink("https://settings")).toBeNull();
    expect(routeFromDeepLink("not a url")).toBeNull();
  });
});
