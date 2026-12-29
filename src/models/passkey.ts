import type { Account, AccountPasskey } from "@/models/account";
import { buildAccountFromSaveRequest, findSaveMatches } from "@/models/autofillSaveRequest";

export type { AccountPasskey } from "@/models/account";

export function withoutPasskeys(account: Account): Account {
  const result = { ...account };
  delete result.passkeys;
  return result;
}

const reservedAccountIds = new Set<number>();

export function nextAccountId(accounts: Account[]): number {
  let highest = 0;
  for (const account of accounts) highest = Math.max(highest, account.id);
  let id = highest + 1;
  while (reservedAccountIds.has(id)) id++;
  return id;
}

export function preparePasskeyAccount(
  accounts: Account[],
  passkey: AccountPasskey,
  templateId = "default-template",
): { account: Account; created: boolean; release: () => void } {
  const request = {
    webDomain: passkey.rpId,
    username: passkey.userName,
    password: "",
    appName: passkey.rpName,
    packageName: null,
  };
  const matches = findSaveMatches(accounts, request).sameUsername;
  if (matches.length === 1) {
    const existing = matches[0];
    return {
      account: {
        ...existing,
        passkeys: [...(existing.passkeys ?? []), passkey],
        updatedAt: passkey.createdAt,
      },
      created: false,
      release: () => {},
    };
  }
  const id = nextAccountId(accounts);
  const account: Account = {
    ...buildAccountFromSaveRequest(request, templateId, passkey.createdAt),
    title: passkey.rpName || passkey.rpId,
    id,
    passkeys: [passkey],
  };
  reservedAccountIds.add(id);
  let released = false;
  return {
    account,
    created: true,
    release: () => {
      if (released) return;
      released = true;
      reservedAccountIds.delete(id);
    },
  };
}
