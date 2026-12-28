import { useSessionStore } from "@/store/sessionStore";

export function SyncErrorBanner() {
  const lastSyncError = useSessionStore((s) => s.lastSyncError);
  const clearSyncError = useSessionStore((s) => s.clearSyncError);

  if (!lastSyncError) return null;

  return (
    <div
      role="alert"
      data-testid="sync-error-banner"
      className="flex items-center justify-between gap-2 border-l-4 border-[var(--color-error)] bg-[var(--color-bg)] px-3 py-2 text-sm font-medium text-[var(--color-text-h)] shadow-sm"
    >
      <span className="flex-1">{lastSyncError}</span>
      <button
        type="button"
        onClick={clearSyncError}
        aria-label="에러 배너 닫기"
        data-testid="sync-error-banner-close"
        className="inline-flex size-[44px] shrink-0 items-center justify-center rounded-md text-[var(--color-text-h)] transition hover:bg-[var(--color-utility-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
      >
        ×
      </button>
    </div>
  );
}

export default SyncErrorBanner;
