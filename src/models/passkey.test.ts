import { describe, expect, it } from "vitest";
import { type AccountPasskey, findPasskeyAccount, preparePasskeyAccount, nextAccountId, withoutPasskeys } from "./passkey";
import { selectAutofillSyncAccounts, selectUnsyncedAccounts } from "./autofillEligibility";
import type { Account } from "./account";
import { findSaveMatches } from "./autofillSaveRequest";

const passkey: AccountPasskey = {
  id: "synthetic-id", rpId: "example.test", rpName: "시험 사이트", userHandle: "synthetic-user",
  userName: "Study", privateKey: "SYNTHETIC-NOT-A-KEY", createdAt: 100,
};
const account = (id: number, domain: string, name = "sTUdy"): Account => ({
  id, domain, templateId: "login", title: "기존 제목", tags: ["기존"], favorite: true,
  createdAt: 1, updatedAt: 2, fields: [
    { id: "user", label: "아이디", type: "email", value: name, order: 0 },
    { id: "pw", label: "비밀번호", type: "password", value: "fixture", order: 1 },
  ],
});

describe("패스키 계정 선택 P-5", () => {
  it("도메인 경계와 아이디를 둘 다 비교하며, 유일한 일치 계정만 수정한 사본을 준비한다", () => {
    const existing = { ...account(5, "login.example.test", " study "), passkeys: [{ ...passkey, id: "old" }] };
    const list = [existing, account(2, "notexample.test"), account(3, "example.test", "different")];
    const result = preparePasskeyAccount(list, passkey);
    expect(result.created).toBe(false);
    expect(result.account).toEqual({ ...existing, passkeys: [...existing.passkeys, passkey], updatedAt: 100 });
    expect(existing.passkeys.map((p) => p.id)).toEqual(["old"]);
    result.release();
  });

  it.each([
    ["일치 없음", [account(2, "example.test.other.test")]],
    ["복수 일치", [account(2, "example.test"), account(4, "shop.example.test")]],
  ] as const)("%s이면 동일 계정에 붙이지 않고 제목·아이디·주소를 갖춘 새 계정을 만든다", (_label, accounts) => {
    const result = preparePasskeyAccount([...accounts], passkey, "login-template");
    try {
      expect(result.created).toBe(true);
      expect(result.account).toMatchObject({ templateId: "login-template", domain: passkey.rpId,
        title: passkey.rpName, websiteUrl: "https://example.test", passkeys: [passkey] });
      expect(result.account.fields.filter((f) => f.type === "email").map((f) => f.value)).toEqual(["Study"]);
      expect(result.account.fields.filter((f) => f.type === "password").every((f) => !f.value)).toBe(true);
      expect(accounts.every((a) => !a.passkeys)).toBe(true);
    } finally { result.release(); }
  });

  it("커밋 전 예약 ID가 일반 추가와 겹치지 않고 release는 여러 번 호출해도 안전하다", () => {
    const result = preparePasskeyAccount([], passkey);
    let later: ReturnType<typeof preparePasskeyAccount> | undefined;
    try {
      expect(nextAccountId([])).not.toBe(result.account.id);
      result.release();
      later = preparePasskeyAccount([], passkey);
      expect(later.account.id).toBe(result.account.id);
      result.release();
      expect(nextAccountId([])).not.toBe(later.account.id);
    } finally { result.release(); later?.release(); }
    expect(nextAccountId([])).toBe(result.account.id);
  });

  it("비밀번호 없는 패스키 계정은 추천도 경고도 없으며 비밀번호 누락 일반 계정의 경고는 남는다", () => {
    const result = preparePasskeyAccount([], passkey);
    try {
      const enabled = { ...account(2, "example.test"), passkeys: [passkey] };
      const plain = { ...withoutPasskeys(result.account), id: 3 };
      const rows = [result.account, enabled, plain];
      expect(selectAutofillSyncAccounts(rows).map((a) => a.id)).toEqual([enabled.id]);
      expect(selectUnsyncedAccounts(rows, [result.account.id, enabled.id]).map(({ account, reasons }) => [account.id, reasons]))
        .toEqual([[enabled.id, ["saveFailed"]], [plain.id, ["missingPassword"]]]);
      expect(result.account.passkeys).toEqual([passkey]);
    } finally { result.release(); }
  });
});

describe("패스키 전용 계정 식별", () => {
  const key = (patch: Partial<AccountPasskey> = {}): AccountPasskey => ({
    ...passkey, rpId: "naver.com", userName: "fixture-id", userHandle: "AQID", ...patch,
  });
  const previous = (patch: Partial<AccountPasskey> = {}) => key({ id: "old", ...patch });

  it.each([
    ["naver.com", "fixture-id", "naver.com", "fixture-id@naver.com"],
    ["naver.com", "fixture-id@naver.com", "naver.com", "fixture-id"],
    ["www.naver.com", "FIXTURE-ID@NAVER.COM", "nid.naver.com", " fixture-id "],
    ["nid.naver.com", "fixture-id", "naver.com", "fixture-id@naver.com"],
    ["mail.naver.com", "fixture-id", "nid.naver.com", "fixture-id@naver.com"],
  ])("공식 네이버 계정 양방향: %s %s → %s %s", (domain, saved, rpId, userName) => {
    const existing = account(5, domain, saved);
    const incoming = key({ rpId, userName });
    const result = preparePasskeyAccount([existing], incoming);
    try {
      expect(result.created).toBe(false);
      expect(result.account).toEqual({ ...existing, updatedAt: incoming.createdAt, passkeys: [incoming] });
      expect(existing.fields[0].value).toBe(saved);
      expect(existing.fields[1].value).toBe("fixture");
      expect(existing.passkeys).toBeUndefined();
    } finally { result.release(); }
  });

  it.each([
    ["example.test", "fixture-id", "example.test", "fixture-id@naver.com"],
    ["evilnaver.com", "fixture-id", "naver.com", "fixture-id@naver.com"],
    ["naver.com.other.test", "fixture-id", "naver.com", "fixture-id@naver.com"],
    ["naver.com", "fixture-id@other.test", "naver.com", "fixture-id"],
    ["naver.com", "different-id@naver.com", "naver.com", "fixture-id"],
    ["naver.com", "fixture-id+tag@naver.com", "naver.com", "fixture-id"],
    ["naver.com", "fixture.id@naver.com", "naver.com", "fixture.id"],
    ["naver.com", "abc@naver.com", "naver.com", "abc"],
    ["naver.com", "fixture-id", "blog.naver.com", "fixture-id@naver.com"],
    ["unreviewed.naver.com", "fixture-id", "naver.com", "fixture-id@naver.com"],
    ["naver.com", "   ", "naver.com", " "],
  ])("별칭 확장 금지: %s %s / %s %s", (domain, saved, rpId, userName) => {
    expect(findPasskeyAccount([account(5, domain, saved)], key({ rpId, userName }))).toBeNull();
  });

  it("사이트 표시가 상충하거나 확인되지 않으면 네이버 별칭을 쓰지 않는다", () => {
    const prior = account(5, "naver.com", "fixture-id");
    const incoming = key({ userName: "fixture-id@naver.com" });
    expect(findPasskeyAccount([{ ...prior, websiteUrl: "https://evil.test/" }], incoming)).toBeNull();
    expect(findPasskeyAccount([{ ...prior, domain: undefined, websiteUrl: undefined }], incoming)).toBeNull();
    expect(findPasskeyAccount([{ ...prior, domain: undefined, websiteUrl: "https://nid.naver.com/login" }], incoming)?.id).toBe(5);
  });

  it("Autofill 비밀번호 저장도 같은 검증된 네이버 별칭 후보를 찾는다", () => {
    const prior = account(5, "naver.com", "fixture-id");
    expect(findSaveMatches([prior], {
      webDomain: "naver.com", username: "fixture-id@naver.com", password: "new-password",
      appName: "NAVER", packageName: null,
    }).sameUsername).toEqual([prior]);
  });

  it("기존 패스키와 동일 RP의 유효한 handle이면 이름이 바뀌어도 하나의 계정에 붙인다", () => {
    const old = previous({ userName: "fixture-old" });
    const existing = { ...account(5, "naver.com", "fixture-old"), passkeys: [old] };
    const incoming = key({ userName: "fixture-new" });
    const result = preparePasskeyAccount([existing], incoming);
    try {
      expect(result.created).toBe(false);
      expect(result.account.fields).toEqual(existing.fields);
      expect(result.account.passkeys).toEqual([old, incoming]);
      expect(existing.passkeys).toEqual([old]);
    } finally { result.release(); }
  });

  it("다른 RP의 동일 handle과 표시 이름은 다른 계정의 증거가 아니다", () => {
    const existing = { ...account(5, "naver.com", "fixture-old"), passkeys: [previous({ rpId: "nid.naver.com" })] };
    expect(findPasskeyAccount([existing], key({ userName: "fixture-new" }))).toBeNull();
    const other = { ...account(5, "other.test", "fixture-id"), passkeys: [previous({ rpId: "other.test" })] };
    expect(findPasskeyAccount([other], key())).toBeNull();
  });

  it.each(["", " ", "A", "AB", "AQID=", "A+ID", "A".repeat(87)])(
    "비어 있거나 비정규·길이 초과 handle은 일치 증거가 아니다: %s", (userHandle) => {
      const existing = { ...account(5, "naver.com", "fixture-old"), passkeys: [previous({ userHandle })] };
      expect(findPasskeyAccount([existing], key({ userHandle, userName: "fixture-new" }))).toBeNull();
    },
  );

  it("별칭·exact username·handle 증거를 종합해 모호하거나 충돌하는 계정은 자동 결합하지 않는다", () => {
    const incoming = key();
    const alias = account(5, "naver.com", "fixture-id@naver.com");
    const exact = account(6, "naver.com", "fixture-id");
    const byHandle = { ...account(7, "naver.com", "fixture-old"), passkeys: [previous()] };
    const anotherHandle = { ...account(8, "naver.com", "fixture-second"), passkeys: [previous({ id: "old-2" })] };
    const wrongHandle = { ...alias, passkeys: [previous({ userHandle: "BAUG" })] };
    const mixedHandles = { ...byHandle, passkeys: [previous(), previous({ id: "old-3", userHandle: "BAUG" })] };
    const wrongDomain = { ...byHandle, domain: "other.test" };
    const wrongWebsite = { ...byHandle, websiteUrl: "https://other.test" };
    for (const list of [[alias, exact], [alias, byHandle], [byHandle, anotherHandle], [wrongHandle], [mixedHandles], [wrongDomain], [wrongWebsite]]) {
      const result = preparePasskeyAccount(list, incoming);
      try { expect(result.created).toBe(true); }
      finally { result.release(); }
    }
    expect(findPasskeyAccount([{ ...alias, passkeys: [previous(), previous({ id: "old-4" })] }], incoming)?.id).toBe(5);
  });
});
