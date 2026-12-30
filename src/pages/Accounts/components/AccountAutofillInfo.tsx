import { websitePresets } from "@/constants/websitePresets";
import { isAutofillEnabled, type Account } from "@/models/account";
import {
  AUTOFILL_EXCLUSION_MESSAGES,
  getAutofillExclusionReasons,
  getAutofillTargets,
} from "@/models/autofillEligibility";

const appNameOf = (packageName: string): string | undefined =>
  websitePresets.find((preset) => preset.packageNames?.includes(packageName))?.name;

interface AccountAutofillInfoProps {
  account: Account;
}

export function AccountAutofillInfo({ account }: AccountAutofillInfoProps) {
  const enabled = isAutofillEnabled(account);
  const { domain, packageNames } = getAutofillTargets(account);
  const reasons = getAutofillExclusionReasons(account);
  const passkeyOnly = !!account.passkeys?.length && reasons.includes("missingPassword");
  const showNotices = enabled && !passkeyOnly;
  const notices = showNotices
    ? reasons.map((reason) => AUTOFILL_EXCLUSION_MESSAGES[reason])
    : [];
  if (showNotices && !domain && packageNames.length === 0) {
    notices.push("웹사이트나 앱이 없어 추천이 뜨지 않습니다. 수정에서 넣어 주십시오.");
  }

  return (
    <section data-testid="account-autofill-info" aria-label="자동완성" className="text-left">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-[var(--color-text)]">자동완성</p>
        <p className="text-sm font-semibold text-[var(--color-text-h)]">{enabled ? "켜짐" : "꺼짐"}</p>
      </div>
      {enabled && (domain || packageNames.length > 0) && (
        <dl className="mt-2 space-y-1.5 text-sm text-[var(--color-text-h)]">
          {domain && (
            <div>
              <dt className="text-xs text-[var(--color-text-muted)]">웹사이트</dt>
              <dd className="break-all">{domain}</dd>
            </div>
          )}
          {packageNames.length > 0 && (
            <div>
              <dt className="text-xs text-[var(--color-text-muted)]">앱</dt>
              {packageNames.map((packageName) => {
                const appName = appNameOf(packageName);
                return (
                  <dd key={packageName} className="break-all">
                    {appName ? `${appName} (${packageName})` : packageName}
                  </dd>
                );
              })}
            </div>
          )}
        </dl>
      )}
      {notices.map((notice) => (
        <p key={notice} className="mt-2 text-xs text-[var(--color-text-muted)]">
          {notice}
        </p>
      ))}
    </section>
  );
}

export default AccountAutofillInfo;
