import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { AUTOFILL_EXCLUSION_MESSAGES, selectUnsyncedAccounts } from "@/models/autofillEligibility";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { useAutofillAutoSyncActive } from "@/hooks/useAutofillAutoSyncActive";

export function UnsyncedAccountsPage() {
  const navigate = useNavigate();
  useFileAuthGuard();
  const accounts = useAccountStore((state) => state.accounts);
  const failedAccountIds = useSessionStore((state) => state.autofillFailedAccountIds);
  const autoSyncActive = useAutofillAutoSyncActive();
  const unsynced = useMemo(
    () => selectUnsyncedAccounts(accounts, failedAccountIds),
    [accounts, failedAccountIds],
  );

  return (
    <PageShell maxWidth="lg">
      <PageHeader
        title="동기화되지 않는 계정"
        leftActions={<BackButton onClick={() => navigate("/settings/autofill")} />}
      />
      {autoSyncActive === false && (
        <p className="mb-3 text-left text-xs text-[var(--color-text-muted)]">
          계정을 고친 뒤 '동기화'를 눌러야 자동완성에 반영돼요.
        </p>
      )}
      {unsynced.length === 0 ? (
        <p className="text-sm text-[var(--color-text)]">동기화되지 않는 계정이 없어요.</p>
      ) : (
        <ul aria-label="동기화되지 않는 계정 목록" className="space-y-3">
          {unsynced.map(({ account, reasons }) => (
            <li key={account.id}>
              <Link
                to={`/accounts/${account.id}/edit`}
                state={{ returnToPrevious: true }}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-4 text-left text-sm transition hover:bg-[var(--color-code-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="break-words font-semibold text-[var(--color-text-h)]">
                    {account.title}
                  </span>
                  {reasons.map((reason) => (
                    <span key={reason} className="text-xs text-[var(--color-text-muted)]">
                      {AUTOFILL_EXCLUSION_MESSAGES[reason]}
                    </span>
                  ))}
                </span>
                <ChevronRight
                  className="h-4 w-4 flex-shrink-0 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}

export default UnsyncedAccountsPage;
