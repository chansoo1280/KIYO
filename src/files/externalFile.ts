import { Capacitor } from "@capacitor/core";
import { KiyoFile } from "@/plugins/kiyofile";
import {
  FileExportError,
  FileExportErrorCode,
} from "./externalFile.error";
import type { KiyoVaultData } from "@/models/vault";
import type { EncryptedKiyoVaultData } from "@/crypto/encryption";
import type { EncryptedKiyoBackupData } from "@/crypto/backupEncryption";
import type { EncryptedKiyoExportData } from "@/crypto/exportEncryption";
import { devLog } from "@/utils/devLog";

export const isNativeFileStorageAvailable = () => Capacitor.isNativePlatform();

export const normalizeDataFileName = (fileName: string) => {
  const trimmedName = fileName.trim() || "kiyo-data";
  return trimmedName.endsWith(".json") ? trimmedName : `${trimmedName}.json`;
};

export const exportBackupFile = async (
  fileName: string,
  data: EncryptedKiyoVaultData | EncryptedKiyoExportData | KiyoVaultData
): Promise<{ success: boolean; uri?: string }> => {
  if (!fileName) {
    devLog.error("exportBackupFile: fileName is empty");
    throw FileExportError.create(
      FileExportErrorCode.INVALID_FILE_NAME,
      "fileName is empty",
      { operation: "exportBackupFile", fileName },
    );
  }
  const normalizedFileName = normalizeDataFileName(fileName);

  if (!isNativeFileStorageAvailable()) {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = normalizedFileName;
    anchor.click();
    URL.revokeObjectURL(url);
    return { success: true, uri: `blob:${normalizedFileName}` };
  }

  try {
    const result = await KiyoFile.saveFile({
      fileName: normalizedFileName,
      mimeType: "application/json",
      data: JSON.stringify(data, null, 2),
    });

    if (result.cancelled) throw FileExportError.userCancelled("exportBackupFile");
    if (!result.success) {
      throw FileExportError.create(
        FileExportErrorCode.WRITE_FAILED,
        "Failed to save backup file",
        { operation: "exportBackupFile", fileName: normalizedFileName },
      );
    }

    return { success: true, uri: result.uri };
  } catch (error) {
    if (error instanceof FileExportError) throw error;
    devLog.error("exportBackupFile: saveFile failed", error instanceof Error ? error.message : String(error), error instanceof Error ? error.stack : "");
    throw FileExportError.create(
      FileExportErrorCode.WRITE_FAILED,
      "Failed to write backup file",
      {
        originalError: error instanceof Error ? error : undefined,
        fileName: normalizedFileName,
        operation: "exportBackupFile",
      },
    );
  }
};

export const writeBackupToUri = async (
  uri: string,
  data: EncryptedKiyoBackupData | EncryptedKiyoVaultData | KiyoVaultData,
  fileName?: string,
  options: { rotate?: boolean } = {}
): Promise<{ success: boolean; errorCode?: string; errorMessage?: string }> => {
  if (!isNativeFileStorageAvailable()) {
    return { success: false, errorCode: "WEB_UNSUPPORTED", errorMessage: "Persistent URI not available on web" };
  }

  try {
    const result = await KiyoFile.writeToUri({
      uri,
      data: JSON.stringify(data, null, 2),
      fileName,
      rotate: options.rotate ?? false,
    });
    return {
      success: result.success,
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
    };
  } catch (error) {
    devLog.error("writeBackupToUri failed", error instanceof Error ? error.message : String(error));
    return { success: false, errorCode: "EXCEPTION", errorMessage: error instanceof Error ? error.message : String(error) };
  }
};

export const readBackupFromUri = async (uri: string): Promise<string | null> => {
  if (!isNativeFileStorageAvailable()) {
    return null;
  }

  try {
    const result = await KiyoFile.readFromUri({ uri });
    return result.success ? result.data : null;
  } catch (error) {
    devLog.error("readBackupFromUri failed", error instanceof Error ? error.message : String(error));
    return null;
  }
};

export const pickBackupFolder = async (): Promise<{
  success: boolean;
  uri?: string;
  cancelled?: boolean;
  errorCode?: string;
}> => {
  if (!isNativeFileStorageAvailable()) {
    return { success: false };
  }

  try {
    const result = await KiyoFile.pickBackupFolder();
    if (result.cancelled) {
      return { success: false, cancelled: true };
    }
    return { success: result.success, uri: result.uri, errorCode: result.errorCode };
  } catch (error) {
    devLog.error("pickBackupFolder failed", error instanceof Error ? error.message : String(error));
    return { success: false };
  }
};

export type BackupFolderCheck =
  | "ok"
  | "noPermission"
  | "folderUnavailable";

export const checkBackupFolder = async (uri: string): Promise<BackupFolderCheck> => {
  if (!isNativeFileStorageAvailable()) return "noPermission";
  try {
    const { hasPermission, folderAccessible } = await KiyoFile.checkUriPermission({ uri });
    if (!hasPermission) return "noPermission";
    return folderAccessible === true ? "ok" : "folderUnavailable";
  } catch (error) {
    devLog.warn("checkBackupFolder failed", error instanceof Error ? error.message : String(error));
    return "folderUnavailable";
  }
};

export const releaseBackupFolder = async (uri: string | null | undefined): Promise<void> => {
  if (!uri || !isNativeFileStorageAvailable()) return;
  try {
    await KiyoFile.releaseUriPermission({ uri });
  } catch (error) {
    devLog.warn("releaseBackupFolder failed", error instanceof Error ? error.message : String(error));
  }
};
