import { describe, it, expect } from "vitest";
import type { Account } from "@/models/account";
import type { AutofillSaveRequest } from "@/plugins/kiyoautofill";
import {
  buildAccountFromSaveRequest,
  findSaveMatches,
  loginTemplateIdOf,
  replacePassword,
} from "@/models/autofillSaveRequest";
import { getAutofillExclusionReasons } from "@/models/autofillEligibility";

const appRequest: AutofillSaveRequest = {
  username: "me",
  password: "new-pw",
  webDomain: null,
  packageName: "com.shop",
  appName: "쇼핑",
};
const webRequest: AutofillSaveRequest = {
  username: "me",
  password: "new-pw",
  webDomain: "login.shop.com",
  packageName: null,
  appName: null,
};

const makeAccount = (overrides: Partial<Account> = {}): Account => ({
  id: 1,
  templateId: "1",
  title: "쇼핑",
  tags: [],
  favorite: false,
  fields: [
    { id: "u", label: "아이디", type: "email", value: "me", order: 1 },
    { id: "p", label: "비밀번호", type: "password", value: "old-pw", order: 2 },
    { id: "m", label: "메모", type: "textarea", value: "메모", order: 3 },
  ],
  createdAt: 0,
  updatedAt: 0,
  packageNames: ["com.shop"],
  domain: "shop.com",
  ...overrides,
});

describe("buildAccountFromSaveRequest", () => {
  it("앱 로그인은 앱 이름과 패키지만 넣고 자동완성 대상이 된다", () => {
    const account = buildAccountFromSaveRequest(appRequest, "1", 100);

    expect(account).toMatchObject({
      title: "쇼핑",
      packageNames: ["com.shop"],
      domain: undefined,
      websiteUrl: undefined,
      createdAt: 100,
    });
    expect(account.fields.map((f) => [f.type, f.value])).toEqual([
      ["email", "me"],
      ["password", "new-pw"],
      ["textarea", ""],
    ]);
    expect(getAutofillExclusionReasons({ ...account, id: 1 })).toEqual([]);
  });

  it("웹 로그인은 웹사이트만 넣는다", () => {
    expect(buildAccountFromSaveRequest(webRequest, "1", 0)).toMatchObject({
      title: "login.shop.com",
      websiteUrl: "https://login.shop.com",
      domain: "login.shop.com",
      packageNames: undefined,
    });
  });

  it("알려진 서비스는 그 이름을 제목으로 쓴다", () => {
    const request = { ...webRequest, webDomain: "nid.naver.com" };
    expect(buildAccountFromSaveRequest(request, "1", 0).title).toBe("Naver");
  });

  it("앱 이름을 모르면 패키지 이름을, 아이디를 모르면 빈 값을 쓴다", () => {
    const account = buildAccountFromSaveRequest(
      { ...appRequest, username: null, appName: null },
      "1",
      0,
    );
    expect(account.title).toBe("com.shop");
    expect(account.fields[0].value).toBe("");
  });
});

describe("findSaveMatches", () => {
  it("같은 앱이나 사이트의 같은 아이디만 찾는다", () => {
    const accounts = [
      makeAccount({ id: 1 }),
      makeAccount({ id: 2, packageNames: ["com.other"], domain: "other.com" }),
      makeAccount({
        id: 3,
        fields: [{ id: "u", label: "아이디", type: "text", value: "someone", order: 1 }],
      }),
    ];

    for (const request of [appRequest, webRequest]) {
      const matches = findSaveMatches(accounts, request);
      expect(matches.sameUsername.map((a) => a.id)).toEqual([1]);
      expect(matches.alreadySaved).toBeNull();
    }
  });

  it.each([["fixture-id", "fixture-id@naver.com"], ["fixture-id@naver.com", "fixture-id"]])(
    "공식 네이버 사이트에서 %s와 %s를 동일 계정 후보로 찾고 같은 비밀번호면 중복 저장하지 않는다", (saved, incoming) => {
      const prior = makeAccount({ domain: "mail.naver.com", websiteUrl: "https://mail.naver.com", fields: makeAccount().fields.map((field, i) => i === 0 ? { ...field, value: saved } : field) });
      const request = { ...webRequest, webDomain: "nid.naver.com", username: incoming };
      expect(findSaveMatches([prior], request)).toEqual({ alreadySaved: null, sameUsername: [prior] });
      expect(findSaveMatches([prior], { ...request, password: "old-pw" }).alreadySaved).toBe(prior);
      expect(prior.fields[0].value).toBe(saved);
    },
  );

  it.each([
    ["other.test", "other.test", "fixture-id@naver.com", null],
    ["naver.com.other.test", "naver.com", "fixture-id@naver.com", null],
    ["evilnaver.com", "naver.com", "fixture-id@naver.com", null],
    ["naver.com", "naver.com", "fixture-id@other.test", null],
    ["naver.com", "naver.com", "fixture-id+tag@naver.com", null],
    ["naver.com", "blog.naver.com", "fixture-id@naver.com", null],
    ["naver.com", null, "fixture-id@naver.com", "com.nhn.android.search"],
    ["naver.com", "naver.com", "fixture-id@naver.com", "com.nhn.android.search"],
  ])("검증되지 않은 서비스 또는 package-only 요청은 별칭을 쓰지 않는다: %s %s %s %s", (domain, webDomain, username, packageName) => {
    const prior = makeAccount({ domain, packageNames: ["com.nhn.android.search"], fields: makeAccount().fields.map((field, i) => i === 0 ? { ...field, value: "fixture-id" } : field) });
    expect(findSaveMatches([prior], { ...webRequest, webDomain, username, packageName, password: "old-pw" })).toEqual({ alreadySaved: null, sameUsername: [] });
  });

  it("상충하는 웹사이트 정보는 별칭을 쓰지 않고 패키지의 기존 exact 규칙은 보존한다", () => {
    const prior = makeAccount({ domain: "naver.com", websiteUrl: "https://other.test", fields: makeAccount().fields.map((field, i) => i === 0 ? { ...field, value: "fixture-id" } : field) });
    expect(findSaveMatches([prior], { ...webRequest, webDomain: "naver.com", username: "fixture-id@naver.com" }).sameUsername).toEqual([]);
    expect(findSaveMatches([prior], { ...appRequest, username: "fixture-id" }).sameUsername).toEqual([prior]);
  });

  it("비밀번호까지 같으면 이미 저장된 계정이다", () => {
    const matches = findSaveMatches([makeAccount()], { ...appRequest, password: "old-pw" });
    expect(matches.alreadySaved?.id).toBe(1);
  });

  it("아이디를 모르면 비밀번호가 같은 계정만 같은 계정으로 본다", () => {
    const request = { ...appRequest, username: null };
    expect(findSaveMatches([makeAccount()], request)).toEqual({
      alreadySaved: null,
      sameUsername: [],
    });
    expect(
      findSaveMatches([makeAccount()], { ...request, password: "old-pw" }).alreadySaved?.id,
    ).toBe(1);
  });
});

describe("replacePassword", () => {
  it("비밀번호만 바꾸고 나머지는 그대로 둔다", () => {
    const account = makeAccount();
    const updated = replacePassword(account, "new-pw");

    expect(updated.fields.map((f) => f.value)).toEqual(["me", "new-pw", "메모"]);
    expect({ ...updated, fields: account.fields }).toEqual(account);
  });

  it("비밀번호 필드가 없으면 추가한다", () => {
    const account = makeAccount({ fields: [makeAccount().fields[0]] });
    expect(replacePassword(account, "new-pw").fields.at(-1)).toMatchObject({
      type: "password",
      value: "new-pw",
      order: 2,
    });
  });
});

describe("loginTemplateIdOf", () => {
  it("로그인 템플릿을 쓰고, 지웠으면 빈 템플릿을 쓴다", () => {
    expect(loginTemplateIdOf([{ id: "9", name: "로그인" }])).toBe("9");
    expect(loginTemplateIdOf([{ id: "2", name: "Wi-Fi" }])).toBe("default-template");
  });
});
