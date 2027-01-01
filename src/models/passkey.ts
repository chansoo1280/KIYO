import type { Account, AccountPasskey } from "@/models/account";
import { buildAccountFromSaveRequest, getLoginUsername } from "@/models/autofillSaveRequest";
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

const NAVER_RPS = new Set(["naver.com", "nid.naver.com"]);
const NAVER_ACCOUNT_HOSTS = new Set(["naver.com", "www.naver.com", "nid.naver.com", "mail.naver.com"]);
const normalizedUsername = (value: string) => value.trim().toLowerCase();

function isNaverAccountContext(account: Account, domain: string | null): boolean {
  if (!domain || !NAVER_ACCOUNT_HOSTS.has(domain.toLowerCase())) return false;
  if (!account.websiteUrl) return true;
  const websiteDomain = extractDomain(account.websiteUrl);
  return websiteDomain !== null && NAVER_ACCOUNT_HOSTS.has(websiteDomain);
}

// 참고: docs/specs/018-passkey/spec.md P-5
function naverLoginAlias(value: string): string | null {
  const local = value.endsWith("@naver.com") ? value.slice(0, -"@naver.com".length) : value;
  return /^[a-z0-9_-]{5,20}$/.test(local) ? local : null;
}

function matchesUsername(account: Account, passkey: AccountPasskey, domain: string | null): boolean {
  if (!domain) return false;
  const saved = normalizedUsername(getLoginUsername(account));
  const incoming = normalizedUsername(passkey.userName);
  if (!saved || !incoming) return false;
  const naver = NAVER_RPS.has(passkey.rpId) && isNaverAccountContext(account, domain);
  if (domainsMatch(domain, passkey.rpId) && saved === incoming) return true;
  if (!naver || saved.endsWith("@naver.com") === incoming.endsWith("@naver.com")) return false;
  const a = naverLoginAlias(saved);
  const b = naverLoginAlias(incoming);
  return a !== null && a === b;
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
  const incomingHandle = validUserHandle(passkey.userHandle) ? passkey.userHandle : null;
  const candidates: { account: Account; conflicting: boolean }[] = [];
  for (const account of accounts) {
    const { domain } = getAutofillTargets(account);
    const handles = (account.passkeys ?? [])
      .filter((key) => key.rpId === passkey.rpId && validUserHandle(key.userHandle))
      .map((key) => key.userHandle);
    const byHandle = incomingHandle !== null && handles.includes(incomingHandle);
    const byUsername = matchesUsername(account, passkey, domain);
    if (!byHandle && !byUsername) continue;
    const conflictingHandle = incomingHandle !== null && handles.some((handle) => handle !== incomingHandle);
    const conflictingDomain = byHandle && domain !== null && !domainsMatch(domain, passkey.rpId) &&
      !(NAVER_RPS.has(passkey.rpId) && isNaverAccountContext(account, domain));
    const websiteHost = account.websiteUrl ? extractDomain(account.websiteUrl) : null;
    const conflictingWebsite = byHandle && Boolean(account.websiteUrl) &&
      (!websiteHost || (!domainsMatch(websiteHost, passkey.rpId) &&
        !(NAVER_RPS.has(passkey.rpId) && isNaverAccountContext(account, domain))));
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
