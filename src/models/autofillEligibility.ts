import { isAutofillEnabled, type Account } from "@/models/account";

export type AutofillExclusionReason =
  | "saveFailed"
  | "missingUsername"
  | "missingPassword"
  | "disabled";

export const AUTOFILL_EXCLUSION_MESSAGES: Record<AutofillExclusionReason, string> = {
  saveFailed: "자동완성에 저장하지 못했습니다. 다시 동기화해 주십시오.",
  missingUsername: "아이디가 없습니다. 이메일이나 텍스트 필드에 아이디를 넣어 주십시오.",
  missingPassword: "비밀번호가 없습니다. 비밀번호 필드에 값을 넣어 주십시오.",
  disabled: "이 계정의 자동완성 사용이 꺼져 있습니다.",
};

const REASON_ORDER: Record<AutofillExclusionReason, number> = {
  saveFailed: 0,
  missingUsername: 1,
  missingPassword: 1,
  disabled: 2,
};

export function getAutofillExclusionReasons(account: Account): AutofillExclusionReason[] {
  const reasons: AutofillExclusionReason[] = [];
  const hasUsername = account.fields.some(
    (field) => (field.type === "email" || field.type === "text") && !!field.value,
  );
  const password = account.fields.filter((field) => field.type === "password").at(-1)?.value;
  if (!hasUsername) reasons.push("missingUsername");
  if (!password) reasons.push("missingPassword");
  if (!isAutofillEnabled(account)) reasons.push("disabled");
  return reasons;
}

export const selectAutofillSyncAccounts = (accounts: Account[]): Account[] =>
  accounts.filter((account) => getAutofillExclusionReasons(account).length === 0);

export interface UnsyncedAccount {
  account: Account;
  reasons: AutofillExclusionReason[];
}

export function selectUnsyncedAccounts(
  accounts: Account[],
  failedAccountIds: number[],
): UnsyncedAccount[] {
  const failed = new Set(failedAccountIds);
  return accounts
    .map((account): UnsyncedAccount => {
      const reasons = getAutofillExclusionReasons(account);
      return {
        account,
        reasons: reasons.length === 0 && failed.has(account.id) ? ["saveFailed"] : reasons,
      };
    })
    .filter(({ account, reasons }) => reasons.length > 0 &&
      !(account.passkeys?.length && reasons.includes("missingPassword")),
    )
    .sort((a, b) => REASON_ORDER[a.reasons[0]] - REASON_ORDER[b.reasons[0]]);
}

export interface AutofillTargets {
  domain: string | null;
  packageNames: string[];
}

const PACKAGE_FIELD_LABELS = ["package", "package name", "app", "application"];

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
};

export function getAutofillTargets(account: Account): AutofillTargets {
  const single =
    account.packageName ||
    account.fields.find(
      (field) => PACKAGE_FIELD_LABELS.includes(field.label.toLowerCase()) && !!field.value,
    )?.value;
  const packageNames = [single, ...(account.packageNames ?? [])].filter(
    (name): name is string => !!name,
  );
  return {
    domain: account.domain || (account.websiteUrl ? hostOf(account.websiteUrl) : null),
    packageNames: [...new Set(packageNames)],
  };
}
