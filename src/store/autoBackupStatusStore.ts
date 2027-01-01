import { create } from "zustand";

export type AutoBackupStatus = "idle" | "ok" | "failed" | "noSpace" | "passwordMissing" | "folderUnavailable";

interface AutoBackupStatusState {
  status: AutoBackupStatus;
  error: string | null;
  setStatus: (status: AutoBackupStatus, error?: string | null) => void;
}

export const useAutoBackupStatusStore = create<AutoBackupStatusState>()((set) => ({
  status: "idle",
  error: null,
  setStatus: (status, error = null) => set({ status, error }),
}));

export const AUTO_BACKUP_STATUS_TEXT: Record<Exclude<AutoBackupStatus, "idle" | "ok">, string> = {
  failed: "자동백업 실패: 다음에 저장할 때 다시 시도합니다.",
  noSpace: "자동백업 실패: 백업 폴더의 저장 공간이 부족합니다. 공간을 비우거나 다른 폴더를 골라 주십시오.",
  passwordMissing: "자동백업 비밀번호를 다시 설정해 주십시오. 설정 > 백업에서 할 수 있습니다.",
  folderUnavailable: "자동백업 폴더를 확인할 수 없습니다. 폴더가 지워졌다면 설정에서 다시 골라 주십시오.",
};

export const AUTO_BACKUP_REVOKED_NOTICE =
  "백업 폴더 접근 권한이 없어져 자동백업을 껐습니다. 설정 > 백업에서 다시 켜 주십시오.";
