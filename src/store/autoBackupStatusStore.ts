import { create } from "zustand";

/**
 * 마지막 자동백업 결과 (메모리만, 저장하지 않음).
 *
 * - idle: 아직 이번 실행에서 백업을 시도하지 않았거나 자동백업이 꺼져 있음
 * - ok: 마지막 백업 파일 쓰기 성공
 * - failed: 마지막 쓰기 실패(일시적일 수 있어 자동백업은 켜 둔 채 다음 저장에서 다시 시도)
 * - passwordMissing: 켜져 있는데 저장된 자동백업 비밀번호가 없음(Keystore 값 유실). 다시 설정해야 함
 * - folderUnavailable: 권한은 있지만 폴더를 확인하지 못함(지워졌거나 클라우드 폴더가 일시적으로 안 됨)
 *
 * docs/specs/auto-backup.md 미결 이슈 3, 5, 8.
 */
export type AutoBackupStatus = "idle" | "ok" | "failed" | "passwordMissing" | "folderUnavailable";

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
  failed: "자동백업 실패: 다음에 저장할 때 다시 시도해요.",
  passwordMissing: "자동백업 비밀번호를 다시 설정해 주세요. 설정 > Data에서 할 수 있어요.",
  folderUnavailable: "자동백업 폴더를 확인할 수 없어요. 폴더가 지워졌다면 설정에서 다시 골라 주세요.",
};

export const AUTO_BACKUP_REVOKED_NOTICE =
  "백업 폴더 접근 권한이 없어져 자동백업을 껐어요. 설정 > Data에서 다시 켜 주세요.";
