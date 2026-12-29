import { describe, expect, it } from "vitest";
import { type AccountPasskey, preparePasskeyAccount, nextAccountId, withoutPasskeys } from "./passkey";
import { selectAutofillSyncAccounts, selectUnsyncedAccounts } from "./autofillEligibility";
import type { Account } from "./account";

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
