import {
  checkBackupFolder,
  releaseBackupFolder,
  type BackupFolderCheck,
} from "@/files/externalFile";
import { clearBackupSecrets, getBackupPassword } from "@/persistence/backupSecrets";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { useSettingsStore } from "@/store/settingsStore";
import { devLog } from "@/utils/devLog";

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

export async function verifyAutoBackupFolder(): Promise<BackupFolderCheck | null> {
  const { autoBackupEnabled, autoBackupUri } = useSettingsStore.getState();
  if (!autoBackupEnabled || !autoBackupUri) return null;
  const result = await checkBackupFolder(autoBackupUri);
  const statusStore = useAutoBackupStatusStore.getState();
  if (result === "noPermission") {
    devLog.warn("[autoBackup] folder permission missing; turning auto-backup off");
    await disableAutoBackup("permissionRevoked");
  } else if (result === "folderUnavailable") {
    statusStore.setStatus("folderUnavailable");
  } else if (statusStore.status === "folderUnavailable") {
    statusStore.setStatus("idle");
  }
  return result;
}

export async function checkAutoBackupPassword(): Promise<boolean> {
  if (!useSettingsStore.getState().autoBackupEnabled) return false;
  try {
    if (await getBackupPassword()) return false;
  } catch {
  }
  useAutoBackupStatusStore.getState().setStatus("passwordMissing");
  return true;
}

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

export function stripBackupGenerationSuffix(fileName: string): string {
  return fileName.replace(/\.prev[12]\.json$/i, ".json");
}
