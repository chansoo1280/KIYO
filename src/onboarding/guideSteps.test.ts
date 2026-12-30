import { describe, it, expect } from "vitest";
import { GUIDE_STEP_TEXT, resolveGuideStep } from "@/onboarding/guideSteps";
import type { EditGuideStep } from "@/onboarding/onboardingStore";

const presentFrom = (ids: string[]) => (id: string) => ids.includes(id);

const resolve = (
  pathname: string,
  present: string[],
  accountCount = 0,
  editStep: EditGuideStep = "fields",
) =>
  resolveGuideStep({
    pathname,
    present: presentFrom(present),
    accountCount,
    editStep,
  });

describe("resolveGuideStep", () => {
  it("/home에서 create-vault가 있으면 create-vault", () => {
    expect(resolve("/home", ["create-vault"])).toBe("create-vault");
    expect(resolve("/home", [])).toBeNull();
  });

  it("/create-vault에서 vault-pin 우선, 없으면 vault-name", () => {
    expect(resolve("/create-vault", ["vault-name", "vault-pin"])).toBe("vault-pin");
    expect(resolve("/create-vault", ["vault-name"])).toBe("vault-name");
    expect(resolve("/create-vault", [])).toBeNull();
  });

  it("/accounts에서 계정이 있으면 done, 템플릿이면 template-list, 비어 있으면 add-account", () => {
    expect(resolve("/accounts", ["template-list"], 1)).toBe("done");
    expect(resolve("/accounts", ["template-list"], 0)).toBe("template-list");
    expect(resolve("/accounts", ["add-account"], 0)).toBe("add-account");
    expect(resolve("/accounts", [], 0)).toBeNull();
  });

  it("/accounts/new에서 editStep에 따라 fields와 save", () => {
    expect(resolve("/accounts/new", ["account-fields", "account-save"], 0, "fields")).toBe("account-fields");
    expect(resolve("/accounts/new", ["account-fields", "account-save"], 0, "save")).toBe("account-save");
    expect(resolve("/accounts/new", ["account-fields"], 0, "save")).toBe("account-fields");
  });

  it("/accounts/:id에서 계정이 있으면 done, 없으면 null", () => {
    expect(resolve("/accounts/abc", [], 1)).toBe("done");
    expect(resolve("/accounts/abc", [], 0)).toBeNull();
  });

  it("/auth와 /settings에서는 null", () => {
    expect(resolve("/auth", ["create-vault"], 1)).toBeNull();
    expect(resolve("/settings", ["create-vault"], 1)).toBeNull();
  });
});

describe("GUIDE_STEP_TEXT", () => {
  it("모든 단계 문구가 있다", () => {
    expect(GUIDE_STEP_TEXT["create-vault"]).toContain("파일 만들기");
    expect(GUIDE_STEP_TEXT["vault-name"]).toContain("나중에 설정에서 바꿀 수 있습니다");
    expect(GUIDE_STEP_TEXT["vault-pin"]).toContain("되찾을 수 없");
    expect(GUIDE_STEP_TEXT["add-account"]).toContain("계정 추가");
    expect(GUIDE_STEP_TEXT["template-list"]).toContain("어떤 정보를 넣을지");
    expect(GUIDE_STEP_TEXT["template-list"]).toContain("직접 입력");
    expect(GUIDE_STEP_TEXT["account-fields"]).toContain("제목과 내용");
    expect(GUIDE_STEP_TEXT["account-fields"]).toContain("비워 둔 채");
    expect(GUIDE_STEP_TEXT["account-save"]).toContain("저장");
    expect(GUIDE_STEP_TEXT.done).toContain("첫 계정이 저장되었습니다");
    expect(GUIDE_STEP_TEXT.done).toContain("준비가 끝났습니다");
  });
});
