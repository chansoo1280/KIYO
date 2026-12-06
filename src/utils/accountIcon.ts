import type { Account } from "@/models/account";
import { extractDomain, domainsMatch } from "./urlUtils";
import { getPresetById } from "@/constants/websitePresets";
import { ACCOUNT_ICON_OPTIONS } from "@/constants/accountIcons";

export function resolveAccountIconId(
  account: Pick<Account, "iconId" | "domain" | "websiteUrl">,
): string | null {
  if (account.iconId && ACCOUNT_ICON_OPTIONS.find((o) => o.id === account.iconId)) {
    return account.iconId;
  }

  const domain = account.domain ?? extractDomain(account.websiteUrl ?? "");
  if (domain) {
    for (const option of ACCOUNT_ICON_OPTIONS) {
      if (option.kind !== "service") continue;
      const preset = getPresetById(option.id);
      if (preset && domainsMatch(domain, preset.domain)) {
        return option.id;
      }
    }
  }

  return null;
}
