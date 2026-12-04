import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Button from "@/components/Button";
import { checkAutoBackupPassword, verifyAutoBackupFolder } from "@/persistence/autoBackup";
import {
  AUTO_BACKUP_REVOKED_NOTICE,
  AUTO_BACKUP_STATUS_TEXT,
  useAutoBackupStatusStore,
} from "@/store/autoBackupStatusStore";
import { useSettingsStore } from "@/store/settingsStore";

/**
 * 계정 목록 위에 자동백업 문제를 보여 준다 (docs/specs/auto-backup.md 미결 이슈 3, 5, 8).
 *
 * - 폴더 권한이 사라져 자동백업을 껐으면 한 번 안내한다("확인"으로 닫음).
 * - 켜져 있는데 마지막 백업이 실패했거나, 비밀번호가 사라졌거나, 폴더를 확인할 수 없으면 경고한다.
 *   볼트 저장 상태("동기화됨")와 따로 보여 줘서 백업이 안 되는데 저장됐다고 오해하지 않게 한다.
 * - 화면이 열릴 때(잠금 해제 직후 등) 폴더 권한과 비밀번호를 확인한다.
 */
export function AutoBackupNotice() {
  const navigate = useNavigate();
  const autoBackupEnabled = useSettingsStore((state) => state.autoBackupEnabled);
  const notice = useSettingsStore((state) => state.autoBackupNotice);
  const setNotice = useSettingsStore((state) => state.setAutoBackupNotice);
  const status = useAutoBackupStatusStore((state) => state.status);

  useEffect(() => {
    if (!autoBackupEnabled) return;
    void verifyAutoBackupFolder().then(() => checkAutoBackupPassword());
    // 화면이 열릴 때만 확인한다. 이후 변화는 저장 결과로 반영된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (notice === "permissionRevoked") {
    return (
      <div
        role="status"
        data-testid="auto-backup-revoked-notice"
        className="mb-2 flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] px-4 py-3 text-xs text-[var(--color-error)]"
      >
        <span className="min-w-0 break-words">{AUTO_BACKUP_REVOKED_NOTICE}</span>
        <Button size="sm" variant="ghost" label="확인" onClick={() => setNotice(null)} />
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
      {status !== "failed" && (
        <Button size="sm" variant="ghost" label="설정" onClick={() => navigate("/settings")} />
      )}
    </div>
  );
}
