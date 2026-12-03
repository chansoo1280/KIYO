import {
  checkBackupFolder,
  releaseBackupFolder,
  type BackupFolderCheck,
} from "@/database/fileExport";
import { clearBackupSecrets, getBackupPassword } from "@/persistence/backupSecrets";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { useSettingsStore } from "@/store/settingsStore";

/**
 * 자동백업 켜짐/꺼짐 상태와 폴더·비밀번호 상태 점검. 동작 전체는 docs/specs/auto-backup.md 참고.
 */

/**
 * 자동백업을 끈다: 폴더 권한 반납, URI·플래그 초기화, 비밀번호와 볼트별 키 삭제.
 * permissionRevoked면 다음에 한 번 보여 줄 안내를 남긴다(스펙 미결 이슈 3).
 */
export async function disableAutoBackup(
  reason: "user" | "permissionRevoked" = "user",
): Promise<void> {
  const settings = useSettingsStore.getState();
  const uri = settings.autoBackupUri;
  await settings.setAutoBackupEnabled(false);
  await settings.setAutoBackupUri(null);
  if (reason === "permissionRevoked") {
    settings.setAutoBackupNotice("permissionRevoked");
  }
  await clearBackupSecrets();
  await releaseBackupFolder(uri);
  useAutoBackupStatusStore.getState().setStatus("idle");
}

/**
 * 자동백업이 켜져 있으면 폴더 권한을 확인한다(스펙 미결 이슈 5).
 * - 영구 권한이 없으면 해제와 같게 처리하고 안내를 남긴다.
 * - 폴더만 확인하지 못했으면(클라우드 폴더 네트워크 문제일 수 있음) 끄지 않고 경고 상태만 둔다.
 */
export async function verifyAutoBackupFolder(): Promise<BackupFolderCheck | null> {
  const { autoBackupEnabled, autoBackupUri } = useSettingsStore.getState();
  if (!autoBackupEnabled || !autoBackupUri) return null;
  const result = await checkBackupFolder(autoBackupUri);
  const statusStore = useAutoBackupStatusStore.getState();
  if (result === "noPermission") {
    console.warn("[autoBackup] folder permission missing; turning auto-backup off");
    await disableAutoBackup("permissionRevoked");
  } else if (result === "folderUnavailable") {
    statusStore.setStatus("folderUnavailable");
  } else if (statusStore.status === "folderUnavailable") {
    statusStore.setStatus("idle");
  }
  return result;
}

/**
 * 자동백업이 켜져 있는데 저장된 비밀번호가 없으면(Keystore 값 유실) 상태에 표시한다(스펙 미결 이슈 8).
 * 비밀번호가 없으면 true.
 */
export async function checkAutoBackupPassword(): Promise<boolean> {
  if (!useSettingsStore.getState().autoBackupEnabled) return false;
  try {
    if (await getBackupPassword()) return false;
  } catch {
    // 읽기 실패도 "없음"으로 본다.
  }
  useAutoBackupStatusStore.getState().setStatus("passwordMissing");
  return true;
}

/**
 * 백업 세대 순환(스펙 미결 이슈 7): 잠금 해제 후 볼트마다 첫 백업 때만 이전 세대를 민다.
 * 이번 세션에서 이미 민 볼트 이름을 기억한다. 잠금/닫기 때 비운다.
 */
const rotatedThisSession = new Set<string>();

export function shouldRotateBackup(fileName: string): boolean {
  return !rotatedThisSession.has(fileName);
}

export function markBackupRotated(fileName: string): void {
  rotatedThisSession.add(fileName);
}

export function resetBackupRotation(): void {
  rotatedThisSession.clear();
}

/** 백업 세대 파일 이름(foo.prev1.json, foo.prev2.json)에서 세대 표시를 뗀다. 복원할 때 볼트 이름으로 쓴다. */
export function stripBackupGenerationSuffix(fileName: string): string {
  return fileName.replace(/\.prev[12]\.json$/i, ".json");
}
