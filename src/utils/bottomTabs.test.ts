import { describe, it, expect } from "vitest";
import { hasBottomTabs } from "./bottomTabs";

describe("hasBottomTabs", () => {
  it("하단 탭이 있는 화면", () => {
    for (const p of ["/accounts", "/templates", "/settings", "/settings/security"]) {
      expect(hasBottomTabs(p)).toBe(true);
    }
  });

  it("하단 탭이 없는 화면", () => {
    for (const p of ["/accounts/abc", "/accounts/new", "/accounts/abc/edit", "/templates/new", "/templates/x/edit", "/home", "/auth"]) {
      expect(hasBottomTabs(p)).toBe(false);
    }
  });
});
