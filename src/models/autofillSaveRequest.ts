import type { Account, AccountField } from "@/models/account";
import type { AutofillSaveRequest } from "@/plugins/kiyoautofill";
import { getAutofillTargets } from "@/models/autofillEligibility";
import { BUILTIN_TEMPLATES } from "@/constants/builtinTemplates";
import { websitePresets } from "@/constants/websitePresets";
import { domainsMatch, normalizeDomain } from "@/utils/urlUtils";

const LOGIN_TEMPLATE = BUILTIN_TEMPLATES[0];

export const getLoginUsername = (account: Account): string =>
  account.fields.find((field) => (field.type === "email" || field.type === "text") && !!field.value)
    ?.value ?? "";

const lastPasswordField = (account: Account): AccountField | undefined =>
  account.fields.filter((field) => field.type === "password").at(-1);

function targetsRequest(account: Account, request: AutofillSaveRequest): boolean {
  const { domain, packageNames } = getAutofillTargets(account);
  if (request.webDomain) return domain !== null && domainsMatch(domain, request.webDomain);
  return request.packageName !== null && packageNames.includes(request.packageName);
}

const sameUsername = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export interface SaveMatches {
  alreadySaved: Account | null;
  sameUsername: Account[];
}

export function findSaveMatches(accounts: Account[], request: AutofillSaveRequest): SaveMatches {
  const { username, password } = request;
  const candidates = accounts.filter(
    (account) =>
      targetsRequest(account, request) &&
      (!username || sameUsername(getLoginUsername(account), username)),
  );
  return {
    alreadySaved:
      candidates.find((account) => lastPasswordField(account)?.value === password) ?? null,
    sameUsername: username ? candidates : [],
  };
}

function titleOf({ webDomain, packageName, appName }: AutofillSaveRequest): string {
  const preset = websitePresets.find((item) =>
    webDomain
      ? domainsMatch(item.domain, webDomain)
      : packageName !== null && item.packageNames?.includes(packageName),
  );
  return (
    preset?.name || appName || (webDomain && normalizeDomain(webDomain)) || packageName || "새 계정"
  );
}

export function buildAccountFromSaveRequest(
  request: AutofillSaveRequest,
  templateId: string,
  now: number,
): Omit<Account, "id"> {
  const values: Partial<Record<AccountField["type"], string>> = {
    email: request.username ?? "",
    password: request.password,
  };
  return {
    templateId,
    title: titleOf(request),
    tags: [],
    favorite: false,
    fields: LOGIN_TEMPLATE.fields.map((field, index) => ({
      id: `${templateId}-${index + 1}`,
      label: field.label,
      type: field.type,
      value: values[field.type] ?? "",
      order: index + 1,
    })),
    createdAt: now,
    updatedAt: now,
    websiteUrl: request.webDomain ? `https://${request.webDomain}` : undefined,
    domain: request.webDomain ?? undefined,
    packageName: request.packageName ?? undefined,
    packageNames: request.packageName ? [request.packageName] : undefined,
  };
}

export function replacePassword(account: Account, password: string): Account {
  const target = lastPasswordField(account);
  if (!target) {
    const order = Math.max(0, ...account.fields.map((field) => field.order)) + 1;
    return {
      ...account,
      fields: [
        ...account.fields,
        { id: `password-${order}`, label: "비밀번호", type: "password", value: password, order },
      ],
    };
  }
  return {
    ...account,
    fields: account.fields.map((field) =>
      field === target ? { ...field, value: password } : field,
    ),
  };
}

export const loginTemplateIdOf = (templates: { id: string; name: string }[]): string =>
  templates.find((template) => template.name === LOGIN_TEMPLATE.name)?.id ?? "default-template";
