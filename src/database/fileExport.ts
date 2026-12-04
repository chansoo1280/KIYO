import { Capacitor } from "@capacitor/core";
import { KiyoFile } from "@/plugins/kiyofile";
import {
  FileExportError,
  FileExportErrorCode,
} from "./fileExport.error";
import type { KiyoVaultData } from "@/models/vault";
import type { EncryptedKiyoVaultData } from "@/crypto/encryption";
import type { EncryptedKiyoBackupData } from "@/crypto/backupEncryption";

export const isNativeFileStorageAvailable = () => Capacitor.isNativePlatform();

export const normalizeDataFileName = (fileName: string) => {
  const trimmedName = fileName.trim() || "kiyo-data";
  return trimmedName.endsWith(".json") ? trimmedName : `${trimmedName}.json`;
};

/**
 * Export vault data as backup file via SAF (Android) or download (web)
 * This is for explicit user-initiated backup, NOT auto-save
 */
export const exportBackupFile = async (
  fileName: string,
  data: EncryptedKiyoVaultData | KiyoVaultData
): Promise<{ success: boolean; uri?: string }> => {
  if (!fileName) {
    console.error("exportBackupFile: fileName is empty");
    throw FileExportError.create(
      FileExportErrorCode.INVALID_FILE_NAME,
      "fileName is empty",
      { operation: "exportBackupFile", fileName },
    );
  }
  const normalizedFileName = normalizeDataFileName(fileName);

  if (!isNativeFileStorageAvailable()) {
    // Web fallback: download blob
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

    if (!result.success) {
      throw FileExportError.create(
        FileExportErrorCode.WRITE_FAILED,
        result.cancelled ? "User cancelled backup" : "Failed to save backup file",
        { operation: "exportBackupFile", fileName: normalizedFileName },
      );
    }

    return { success: true, uri: result.uri };
  } catch (error) {
    if (error instanceof FileExportError) throw error;
    console.error("exportBackupFile: saveFile failed", error instanceof Error ? error.message : String(error), error instanceof Error ? error.stack : "");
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

/**
 * Import vault data from backup file via SAF (Android) or file picker (web)
 */
// export const importBackupFile = async (): Promise<{
//   success: boolean;
//   data?: string;
//   uri?: string;
// }> => {
//   if (!isNativeFileStorageAvailable()) {
//     // Web: cannot programmatically open file picker from here
//     // Caller should use <input type="file"> and pass data directly
//     throw FileExportError.create(
//       FileExportErrorCode.READ_FAILED,
//       "Web import requires file input element",
//       { operation: "importBackupFile" },
//     );
//   }
//
//   try {
//     const result = await KiyoFile.openFile({
//       mimeType: "application/json",
//     });
//
//     if (!result.success) {
//       return { success: false, uri: result.uri };
//     }
//
//     return { success: true, data: result.data, uri: result.uri };
//   } catch (error) {
//     console.error("importBackupFile: openFile failed", error instanceof Error ? error.message : String(error));
//     throw FileExportError.create(
//       FileExportErrorCode.READ_FAILED,
//       "Failed to open backup file",
//       {
//         originalError: error instanceof Error ? error : undefined,
//         operation: "importBackupFile",
//       },
//     );
//   }
// };

/**
 * Write to existing SAF URI (for auto-backup)
 */
export const writeBackupToUri = async (
  uri: string,
  data: EncryptedKiyoBackupData | EncryptedKiyoVaultData | KiyoVaultData,
  fileName?: string,
  options: { rotate?: boolean } = {}
): Promise<{ success: boolean; errorCode?: string; errorMessage?: string }> => {
  if (!isNativeFileStorageAvailable()) {
    // Web: no persistent URI support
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
    console.error("writeBackupToUri failed", error instanceof Error ? error.message : String(error));
    return { success: false, errorCode: "EXCEPTION", errorMessage: error instanceof Error ? error.message : String(error) };
  }
};

/**
 * Read from existing SAF URI
 */
export const readBackupFromUri = async (uri: string): Promise<string | null> => {
  if (!isNativeFileStorageAvailable()) {
    return null;
  }

  try {
    const result = await KiyoFile.readFromUri({ uri });
    return result.success ? result.data : null;
  } catch (error) {
    console.error("readBackupFromUri failed", error instanceof Error ? error.message : String(error));
    return null;
  }
};

/**
 * Pick backup folder via SAF (for auto-backup setup)
 * cancelled: 사용자가 취소. errorCode PERSIST_FAILED: 폴더는 골랐지만 영구 권한을 받지 못함.
 */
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
    console.error("pickBackupFolder failed", error instanceof Error ? error.message : String(error));
    return { success: false };
  }
};

export type BackupFolderCheck =
  /** 영구 권한이 있고 폴더도 쓸 수 있다 */
  | "ok"
  /** 영구 권한 기록이 없다. 다시 고르기 전에는 쓸 수 없다 */
  | "noPermission"
  /** 권한은 있지만 폴더를 확인하지 못했다(지워졌거나 클라우드 폴더가 일시적으로 안 됨) */
  | "folderUnavailable";

/**
 * 자동백업 폴더 권한 확인 (docs/specs/auto-backup.md 미결 이슈 5).
 * 확인 자체가 실패하면 "folderUnavailable"로 본다. 자동백업을 끄는 건 "noPermission"일 때만이다.
 */
export const checkBackupFolder = async (uri: string): Promise<BackupFolderCheck> => {
  if (!isNativeFileStorageAvailable()) return "noPermission";
  try {
    const { hasPermission, folderAccessible } = await KiyoFile.checkUriPermission({ uri });
    if (!hasPermission) return "noPermission";
    return folderAccessible === true ? "ok" : "folderUnavailable";
  } catch (error) {
    console.warn("checkBackupFolder failed", error instanceof Error ? error.message : String(error));
    return "folderUnavailable";
  }
};

/** 자동백업을 끄거나 폴더를 바꿀 때 옛 폴더의 영구 권한을 반납한다. 실패해도 무시한다. */
export const releaseBackupFolder = async (uri: string | null | undefined): Promise<void> => {
  if (!uri || !isNativeFileStorageAvailable()) return;
  try {
    await KiyoFile.releaseUriPermission({ uri });
  } catch (error) {
    console.warn("releaseBackupFolder failed", error instanceof Error ? error.message : String(error));
  }
};
