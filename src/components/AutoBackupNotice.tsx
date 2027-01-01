import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Button from "@/components/Button";
import { Check, Settings } from "lucide-react";
import { checkAutoBackupPassword, verifyAutoBackupFolder } from "@/persistence/autoBackup";
import {
  AUTO_BACKUP_REVOKED_NOTICE,
  AUTO_BACKUP_STATUS_TEXT,
  useAutoBackupStatusStore,
} from "@/store/autoBackupStatusStore";
import { useSettingsStore } from "@/store/settingsStore";

export function AutoBackupNotice() {
  const navigate = useNavigate();
  const autoBackupEnabled = useSettingsStore((state) => state.autoBackupEnabled);
  const notice = useSettingsStore((state) => state.autoBackupNotice);
  const setNotice = useSettingsStore((state) => state.setAutoBackupNotice);
  const status = useAutoBackupStatusStore((state) => state.status);

  useEffect(() => {
    if (!autoBackupEnabled) return;
    void verifyAutoBackupFolder().then(() => checkAutoBackupPassword());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 화면이 열릴 때 한 번만 확인하고, 이후 변화는 저장 결과로 반영한다
  }, []);

  if (notice === "permissionRevoked") {
    return (
      <div
        role="status"
        data-testid="auto-backup-revoked-notice"
        className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs text-[var(--color-error)]"
      >
        <span className="min-w-0 break-words">{AUTO_BACKUP_REVOKED_NOTICE}</span>
        <Button size="sm" variant="ghost" label={<Check size={18} aria-hidden="true" />} className="!size-[44px] !p-0" aria-label="확인" onClick={() => setNotice(null)} />
      </div>
    );
  }

  if (!autoBackupEnabled || status === "idle" || status === "ok") return null;

  return (
    <div
      role="status"
      data-testid="auto-backup-status-banner"
      className="mb-2 flex items-center justify-between gap-3 text-xs text-[var(--color-error)]"
    >
      <span className="min-w-0 break-words">{AUTO_BACKUP_STATUS_TEXT[status]}</span>
      {status !== "failed" && status !== "noSpace" && (
        <Button size="sm" variant="ghost" label={<Settings size={18} aria-hidden="true" />} className="!size-[44px] !p-0" aria-label="설정" onClick={() => navigate("/settings")} />
      )}
    </div>
  );
}
