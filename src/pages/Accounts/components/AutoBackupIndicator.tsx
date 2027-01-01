import { Spinner } from "@/components/feedback/Spinner";
import { useAccountStore } from "@/store/accountStore";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { useSettingsStore } from "@/store/settingsStore";

export function AutoBackupIndicator() {
  const syncStatus = useAccountStore((state) => state.syncStatus);
  const autoBackupStatus = useAutoBackupStatusStore((state) => state.status);
  const autoBackupEnabled = useSettingsStore((state) => state.autoBackupEnabled);

  const syncing = syncStatus === "syncing";
  const backedUp = syncStatus === "synced" && autoBackupStatus === "ok";
  if (!autoBackupEnabled || (!syncing && !backedUp)) return null;

  return (
    <span
      role="status"
      data-testid="auto-backup-indicator"
      className={`pointer-events-none absolute -top-2 right-0 flex items-center gap-1 whitespace-nowrap text-[10px] leading-none ${
        syncing ? "text-[var(--color-text-muted)]" : "text-[var(--color-success)]"
      }`}
    >
      {syncing && <Spinner size="sm" className="!h-2.5 !w-2.5" aria-hidden />}
      {syncing ? "자동 백업 중…" : "자동 백업됨"}
    </span>
  );
}
