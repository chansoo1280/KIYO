import { describe, it, expect } from "vitest";
import { BUILTIN_TEMPLATES } from "./builtinTemplates";

const byName = (name: string) => {
  const template = BUILTIN_TEMPLATES.find((t) => t.name === name);
  if (!template) throw new Error(`missing template: ${name}`);
  return template;
};

describe("BUILTIN_TEMPLATES", () => {
  it("로그인, API 키, 신용/체크카드, 은행 계좌, Wi-Fi 다섯 개다", () => {
    expect(BUILTIN_TEMPLATES.map((t) => t.name)).toEqual(["로그인", "API 키", "신용/체크카드", "은행 계좌", "Wi-Fi"]);
  });

  it("로그인은 아이디/이메일, 비밀번호, 메모만 가진다", () => {
    expect(byName("로그인").fields.map((f) => [f.label, f.type])).toEqual([
      ["아이디/이메일", "email"],
      ["비밀번호", "password"],
      ["메모", "textarea"],
    ]);
  });

  it("로그인 외 템플릿에는 비밀번호 종류 필드가 없다", () => {
    const others = BUILTIN_TEMPLATES.filter((t) => t.name !== "로그인");
    for (const template of others) {
      expect(template.fields.filter((f) => f.type === "password")).toEqual([]);
    }
  });

  it("카드 템플릿은 카드번호·CVC·카드 비밀번호를 숨김 텍스트로 둔다", () => {
    const card = byName("신용/체크카드");
    const secretLabels = card.fields.filter((f) => f.type === "secret").map((f) => f.label);
    expect(secretLabels).toEqual(["카드번호", "CVC", "카드 비밀번호 (앞 2자리)"]);
    expect(card.fields.find((f) => f.label === "카드 종류")?.options).toEqual([
      "Visa", "Mastercard", "Amex", "JCB", "BC", "UnionPay", "국내 전용", "기타",
    ]);
  });

  it("은행 계좌 템플릿은 국내 기준 필드를 가진다", () => {
    expect(byName("은행 계좌").fields.map((f) => [f.label, f.type])).toEqual([
      ["은행명", "text"],
      ["계좌번호", "text"],
      ["예금주", "text"],
      ["계좌 비밀번호", "secret"],
      ["메모", "textarea"],
    ]);
  });

  it("Wi-Fi 보안 방식 선택지를 공유기 표기대로 둔다", () => {
    expect(byName("Wi-Fi").fields.find((f) => f.label === "보안 방식")?.options).toEqual([
      "WPA3", "WPA2/WPA3", "WPA2", "WPA", "WEP", "없음(개방)",
    ]);
  });
});
