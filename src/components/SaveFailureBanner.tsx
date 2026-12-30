import { useState } from "react";
import { useLocation } from "react-router-dom";
import { saveStoresToFile } from "@/persistence/vaultPersistence";
import { useSessionStore } from "@/store/sessionStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";

export const LOST_ON_LOCK_MESSAGE = "저장하지 못한 변경이 있어 사라졌습니다.";

const bannerButton =
  "inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-md px-2 py-1 text-[var(--color-text-h)] transition hover:bg-[var(--color-utility-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]";

export function SaveFailureBanner() {
  const { pathname } = useLocation();
  const initialized = useSessionStore((s) => s.initialized);
  const locked = useSessionStore((s) => Boolean(s.salt) && !s.cryptoKey);
  const saveFailed = useUnsavedChangesStore((s) => s.saveFailed);
  const saveError = useUnsavedChangesStore((s) => s.saveError);
  const failureCount = useUnsavedChangesStore((s) => s.failureCount);
  const lostOnLock = useUnsavedChangesStore((s) => s.lostOnLock);
  const clearLostNotice = useUnsavedChangesStore((s) => s.clearLostNotice);
  const [dismissed, setDismissed] = useState<{ count: number; pathname: string } | null>(null);
  const [retrying, setRetrying] = useState(false);

  if (!initialized || locked) return null;

  if (lostOnLock) {
    return (
      <div
        role="status"
        data-testid="save-lost-notice"
        className="flex items-center justify-between gap-2 border-l-4 border-[var(--color-warning)] bg-[var(--color-bg)] px-3 py-2 text-sm font-medium text-[var(--color-text-h)] shadow-sm"
      >
        <span className="flex-1">{LOST_ON_LOCK_MESSAGE}</span>
        <button type="button" onClick={clearLostNotice} className={bannerButton}>
          확인
        </button>
      </div>
    );
  }

  const isDismissed =
    dismissed !== null && dismissed.count === failureCount && dismissed.pathname === pathname;
  if (!saveFailed || isDismissed) return null;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await saveStoresToFile();
    } catch {
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="alert"
      data-testid="save-failure-banner"
      className="flex items-center justify-between gap-2 border-l-4 border-[var(--color-error)] bg-[var(--color-bg)] px-3 py-2 text-sm font-medium text-[var(--color-text-h)] shadow-sm"
    >
      <span className="flex-1">
        저장하지 못했습니다. {saveError ?? ""} 바뀐 내용은 앱을 닫거나 잠그기 전에 다시 저장해야 남습니다.
      </span>
      <button
        type="button"
        onClick={() => void handleRetry()}
        disabled={retrying}
        className={`${bannerButton} border border-[var(--color-border)] font-semibold`}
      >
        {retrying ? "저장 중…" : "다시 저장"}
      </button>
      <button
        type="button"
        onClick={() => setDismissed({ count: failureCount, pathname })}
        aria-label="저장 실패 배너 닫기"
        className={`${bannerButton} size-[44px]`}
      >
        ×
      </button>
    </div>
  );
}

export default SaveFailureBanner;
