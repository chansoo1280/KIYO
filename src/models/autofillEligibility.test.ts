import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import type { Account } from "@/models/account";
import {
  getAutofillExclusionReasons,
  getAutofillTargets,
  selectAutofillSyncAccounts,
  selectUnsyncedAccounts,
  type AutofillExclusionReason,
  type AutofillTargets,
} from "@/models/autofillEligibility";

interface SharedCase {
  name: string;
  account: Account;
  reasons: AutofillExclusionReason[];
  targets: AutofillTargets;
}

const cases: SharedCase[] = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), "android/app/src/test/resources/autofill-eligibility.json"),
    "utf8",
  ),
);

const byName = (name: string) => cases.find((item) => item.name === name)!.account;

describe("자동완성 대상 판단 (Android와 함께 쓰는 자료)", () => {
  it.each(cases)("$name", ({ account, reasons, targets }) => {
    expect(getAutofillExclusionReasons(account)).toEqual(reasons);
    expect(getAutofillTargets(account)).toEqual(targets);
  });

  it("동기화하는 계정과 빠지는 계정을 더하면 전체다", () => {
    const accounts = cases.map((item) => item.account);
    const synced = selectAutofillSyncAccounts(accounts);
    const unsynced = selectUnsyncedAccounts(accounts, []);
    expect(synced.map((a) => a.id)).toEqual(
      cases.filter((item) => item.reasons.length === 0).map((item) => item.account.id),
    );
    expect(synced.length + unsynced.length).toBe(accounts.length);
  });
});

describe("selectUnsyncedAccounts", () => {
  it("저장 실패, 값 없음, 꺼짐 순서로 보인다", () => {
    const off = byName("꺼짐");
    const missing = byName("꺼짐과 비밀번호 없음");
    const failed = byName("이메일과 비밀번호");
    const result = selectUnsyncedAccounts([off, missing, failed], [failed.id]);
    expect(result.map(({ account, reasons }) => [account.id, reasons])).toEqual([
      [failed.id, ["saveFailed"]],
      [missing.id, ["missingPassword", "disabled"]],
      [off.id, ["disabled"]],
    ]);
  });
});
