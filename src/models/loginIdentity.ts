import type { Account } from "@/models/account";
import { getAutofillTargets, type AutofillTargets } from "@/models/autofillEligibility";
import { domainsMatch, extractDomain } from "@/utils/urlUtils";

export interface LoginTarget {
  webDomain: string | null;
  packageName: string | null;
}

export const getLoginUsername = (account: Account): string =>
  account.fields.find((field) => (field.type === "email" || field.type === "text") && !!field.value)
    ?.value ?? "";

export function matchesLoginTarget({ domain, packageNames }: AutofillTargets, target: LoginTarget): boolean {
  if (target.webDomain) return domain !== null && domainsMatch(domain, target.webDomain);
  return target.packageName !== null && packageNames.includes(target.packageName);
}

const NAVER_LOGIN_DOMAINS = new Set(["naver.com", "nid.naver.com"]);
const NAVER_ACCOUNT_HOSTS = new Set(["naver.com", "www.naver.com", "nid.naver.com", "mail.naver.com"]);
export function isVerifiedNaverTarget(target: LoginTarget): boolean {
  return target.packageName === null && target.webDomain !== null && NAVER_LOGIN_DOMAINS.has(target.webDomain);
}

const normalizedUsername = (value: string) => value.trim().toLowerCase();

export function isNaverAccountContext(account: Account, domain: string | null): boolean {
  if (!domain || !NAVER_ACCOUNT_HOSTS.has(domain.toLowerCase())) return false;
  if (!account.websiteUrl) return true;
  const websiteDomain = extractDomain(account.websiteUrl);
  return websiteDomain !== null && NAVER_ACCOUNT_HOSTS.has(websiteDomain);
}

// 참고: docs/specs/017-autofill-save-request/spec.md FR-006, 018-passkey/spec.md FR-009
function naverLoginAlias(value: string): string | null {
  const local = value.endsWith("@naver.com") ? value.slice(0, -"@naver.com".length) : value;
  return /^[a-z0-9_-]{5,20}$/.test(local) ? local : null;
}

export function matchesLoginIdentity(account: Account, target: LoginTarget, username: string): boolean {
  const { domain, packageNames } = getAutofillTargets(account);
  const saved = normalizedUsername(getLoginUsername(account));
  const incoming = normalizedUsername(username);
  if (!saved || !incoming) return false;
  if (matchesLoginTarget({ domain, packageNames }, target) && saved === incoming) return true;
  const naver = isVerifiedNaverTarget(target) && isNaverAccountContext(account, domain);
  if (!naver || saved.endsWith("@naver.com") === incoming.endsWith("@naver.com")) return false;
  const a = naverLoginAlias(saved);
  const b = naverLoginAlias(incoming);
  return a !== null && a === b;
}

