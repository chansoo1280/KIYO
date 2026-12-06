import { describe, it, expect } from "vitest";
import { ACCOUNT_ICON_OPTIONS, getAccountIconOption } from "./accountIcons";
import { getPresetById } from "./websitePresets";

describe("accountIcons", () => {
  it("총 25개(서비스 13, 일반 12) 옵션이 있다", () => {
    expect(ACCOUNT_ICON_OPTIONS).toHaveLength(25);
    const services = ACCOUNT_ICON_OPTIONS.filter((o) => o.kind === "service");
    const generics = ACCOUNT_ICON_OPTIONS.filter((o) => o.kind === "generic");
    expect(services).toHaveLength(13);
    expect(generics).toHaveLength(12);
  });

  it("id 중복이 없다", () => {
    const ids = ACCOUNT_ICON_OPTIONS.map((o) => o.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("microsoft는 서비스 목록에 없다", () => {
    const ids = ACCOUNT_ICON_OPTIONS.filter((o) => o.kind === "service").map((o) => o.id);
    expect(ids).not.toContain("microsoft");
  });

  it("모든 서비스 id가 getPresetById로 찾아진다", () => {
    const services = ACCOUNT_ICON_OPTIONS.filter((o) => o.kind === "service");
    for (const option of services) {
      const preset = getPresetById(option.id);
      expect(preset).toBeDefined();
      expect(preset?.name).toBe(option.name);
    }
  });

  it("모든 일반 id가 generic:으로 시작한다", () => {
    const generics = ACCOUNT_ICON_OPTIONS.filter((o) => o.kind === "generic");
    for (const option of generics) {
      expect(option.id.startsWith("generic:")).toBe(true);
    }
  });

  it("getAccountIconOption으로 id로 찾는다", () => {
    expect(getAccountIconOption("github")).toEqual({ id: "github", name: "GitHub", kind: "service" });
    expect(getAccountIconOption("generic:bank")).toEqual({ id: "generic:bank", name: "은행", kind: "generic" });
    expect(getAccountIconOption("unknown")).toBeUndefined();
  });
});