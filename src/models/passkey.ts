import type { Account, AccountPasskey } from "@/models/account";
import { buildAccountFromSaveRequest } from "@/models/autofillSaveRequest";
import { isNaverAccountContext, isVerifiedNaverTarget, matchesLoginIdentity } from "@/models/loginIdentity";
import { getAutofillTargets } from "@/models/autofillEligibility";
import { domainsMatch, extractDomain } from "@/utils/urlUtils";
import { fromBase64, toBase64Url } from "@/crypto/crypto.utils";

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

function validUserHandle(encoded: string): boolean {
  if (!encoded || encoded.length > 86 || !/^[A-Za-z0-9_-]+$/.test(encoded)) return false;
  try {
    const bytes = fromBase64(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    return bytes.length > 0 && bytes.length <= 64 && toBase64Url(bytes) === encoded;
  } catch {
    return false;
  }
}

export function findPasskeyAccount(accounts: Account[], passkey: AccountPasskey): Account | null {
  if (!passkey.rpId) return null;
  const target = { webDomain: passkey.rpId, packageName: null };
  const incomingHandle = validUserHandle(passkey.userHandle) ? passkey.userHandle : null;
  const candidates: { account: Account; conflicting: boolean }[] = [];
  for (const account of accounts) {
    const { domain } = getAutofillTargets(account);
    const handles = (account.passkeys ?? [])
      .filter((key) => key.rpId === passkey.rpId && validUserHandle(key.userHandle))
      .map((key) => key.userHandle);
    const byHandle = incomingHandle !== null && handles.includes(incomingHandle);
    const byUsername = matchesLoginIdentity(account, target, passkey.userName);
    if (!byHandle && !byUsername) continue;
    const conflictingHandle = incomingHandle !== null && handles.some((handle) => handle !== incomingHandle);
    const conflictingDomain = byHandle && domain !== null && !domainsMatch(domain, passkey.rpId) &&
      !(isVerifiedNaverTarget(target) && isNaverAccountContext(account, domain));
    const websiteHost = account.websiteUrl ? extractDomain(account.websiteUrl) : null;
    const conflictingWebsite = byHandle && Boolean(account.websiteUrl) &&
      (!websiteHost || (!domainsMatch(websiteHost, passkey.rpId) &&
        !(isVerifiedNaverTarget(target) && isNaverAccountContext(account, domain))));
    candidates.push({ account, conflicting: conflictingHandle || conflictingDomain || conflictingWebsite });
  }
  return candidates.length === 1 && !candidates[0].conflicting ? candidates[0].account : null;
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
  const existing = findPasskeyAccount(accounts, passkey);
  if (existing) {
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
