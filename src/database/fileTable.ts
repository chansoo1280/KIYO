import { db, type FileRecord } from "@/database/db";
import { iosFileTable, isIOS } from "@/database/iosFileTable";
import { toBase64, fromBase64 } from "@/crypto/crypto.utils";
import { isEncryptedKiyoVaultData } from "@/crypto/encryption";
import type { KiyoVaultData } from "@/models/vault";
import type { EncryptedKiyoVaultData } from "@/crypto/encryption";
import {
  FileStorageError,
  FileStorageErrorCode,
  isQuotaExceededError,
} from "./fileStorage.error";
import { devLog } from "@/utils/devLog";

export type { FileRecord };

/** Metadata shown by the vault list; authentication always reads the actual envelope. */
export type FileListItem = Pick<FileRecord, "id" | "fileName" | "encrypted">;

import { normalizeDataFileName } from "@/files/externalFile";

export type ActiveFileInfo = { revision?: string } & (
  | { encrypted: true; fileData: EncryptedKiyoVaultData; salt: Uint8Array; activeFileName: string }
  | { encrypted: false; fileData: KiyoVaultData; salt: null; activeFileName: string }
  | { encrypted: false; fileData: null; salt: null; activeFileName: null });


const dexieFileTable = {
  async updateFileRecord(fileName: string, salt?: Uint8Array): Promise<void> {
    const saltBase64 = salt ? toBase64(salt) : undefined;
    const now = Date.now();
    const updatedCount = await db.files
      .where("id")
      .equals(fileName)
      .modify({
        fileName,
        salt: saltBase64,
        updatedAt: now,
      });
    if (updatedCount === 0) {
      devLog.warn(
        `updateFileRecord: No existing file record found for "${fileName}", skipping update (salt-only mode)`,
      );
    }
  },

  async getFileRecord(fileName: string): Promise<FileRecord | null> {
    const record = await db.files.get(fileName);
    return record ?? null;
  },

  async getFileInfo(fileName: string): Promise<ActiveFileInfo> {
    const fileRecord = await db.files.get(fileName);
    if (!fileRecord) {
      return {
        activeFileName: null,
        salt: null,
        encrypted: false,
        fileData: null,
      };
    }
    const parsedData = JSON.parse(fileRecord.fileData);
    const isEncrypted = isEncryptedKiyoVaultData(parsedData);
    if (isEncrypted) {
      return {
        activeFileName: fileRecord.fileName,
        salt: fromBase64(fileRecord.salt!),
        fileData: parsedData,
        encrypted: true,
      };
    }
    return {
      activeFileName: fileRecord.fileName,
      salt: null,
      fileData: parsedData,
      encrypted: false,
    };
  },

  async upsertFileRecord(
    fileName: string,
    fileData: KiyoVaultData | EncryptedKiyoVaultData,
  ): Promise<void> {
    const now = Date.now();

    const isEncrypted = isEncryptedKiyoVaultData(fileData);
    try {
      const existing = await db.files.get(fileName);
      const fileDataRecord: FileRecord = {
        id: fileName,
        fileName,
        fileData: JSON.stringify(fileData),
        encrypted: isEncrypted,
        salt: isEncrypted && "salt" in fileData ? fileData.salt : undefined,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await db.files.put(fileDataRecord);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        throw FileStorageError.storageQuotaExceeded(error instanceof Error ? error : undefined);
      }
      throw error;
    }
  },

  async getAllFileNames(): Promise<string[]> {
    // The v15 fileName index contains strings. Callers check membership only;
    // there is no need to clone any vault payload into the renderer.
    return (await db.files.orderBy("fileName").keys()) as string[];
  },

  async hasFiles(): Promise<boolean> {
    return (await db.files.count()) > 0;
  },

  async getFileList(): Promise<FileListItem[]> {
    // encrypted is not an indexed column in v15. The initial value read is
    // unavoidable without a migration, but retain only list metadata in UI state.
    return (await db.files.toArray()).map(({ id, fileName, encrypted }) => ({
      id,
      fileName,
      encrypted,
    }));
  },

  async resolveFileName(desired: string): Promise<string> {
    const normalized = normalizeDataFileName(desired);
    const existing = new Set(await db.files.toCollection().primaryKeys());
    if (!existing.has(normalized)) return normalized;

    const base = normalized.replace(/\.json$/, "");
    const suffixMatch = base.match(/\((\d+)\)$/);
    const startCounter = suffixMatch ? Number(suffixMatch[1]) : 0;
    const stem = suffixMatch ? base.slice(0, -suffixMatch[0].length) : base;

    for (let i = startCounter + 1; ; i++) {
      const candidate = `${stem}(${i}).json`;
      if (!existing.has(candidate)) return candidate;
    }
  },

  async renameFileRecord(oldName: string, newName: string): Promise<void> {
    if (!newName || typeof newName !== "string") {
      throw FileStorageError.invalidFileName(String(newName));
    }
    if (oldName === newName) return;
    await db.transaction("rw", db.files, async () => {
      const existing = await db.files.get(oldName);
      if (!existing) {
        throw FileStorageError.fileNotFound(oldName);
      }
      if (await db.files.get(newName)) {
        throw FileStorageError.fileAlreadyExists(newName);
      }
      await db.files.put({
        ...existing,
        id: newName,
        fileName: newName,
        updatedAt: Date.now(),
      });
      await db.files.delete(oldName);
    });
  },

  async deleteFileRecord(fileName: string): Promise<void> {
    if (!fileName || typeof fileName !== "string") {
      throw FileStorageError.create(
        FileStorageErrorCode.INVALID_FILE_NAME,
        "잘못된 파일 이름입니다.",
        { operation: "delete", fileName },
      );
    }

    let existing: FileRecord | null;
    try {
      existing = await db.files.get(fileName) ?? null;
    } catch (dbError) {
      const original =
        dbError instanceof Error ? dbError : new Error(String(dbError));
      devLog.error(
        `[deleteFileRecord] IndexedDB read failed for "${fileName}":`,
        original.message,
      );
      throw FileStorageError.create(
        FileStorageErrorCode.DATABASE_ERROR,
        `파일 조회 실패: ${fileName}`,
        { originalError: original, fileName, operation: "delete" },
      );
    }

    if (!existing) {
      devLog.warn(
        `[deleteFileRecord] No existing file record found for "${fileName}", skipping delete`,
      );
      throw FileStorageError.fileNotFound(fileName, undefined);
    }

    let deletedCount: number;
    try {
      deletedCount = await db.files.where("id").equals(fileName).delete();
    } catch (dbError) {
      const original =
        dbError instanceof Error ? dbError : new Error(String(dbError));
      devLog.error(
        `[deleteFileRecord] IndexedDB delete failed for "${fileName}":`,
        original.message,
      );
      throw FileStorageError.fileDeleteError(fileName, original);
    }

    if (deletedCount === 0) {
      devLog.warn(
        `[deleteFileRecord] Delete affected 0 rows for "${fileName}"`,
      );
      throw FileStorageError.fileDeleteError(
        fileName,
        new Error("no rows deleted"),
      );
    }

    devLog.log(`[deleteFileRecord] Deleted file "${fileName}" (rows=${deletedCount})`);
  },
};

export const fileTable: typeof dexieFileTable = {
  updateFileRecord: (...args) => (isIOS() ? iosFileTable : dexieFileTable).updateFileRecord(...args),
  getFileRecord: (...args) => (isIOS() ? iosFileTable : dexieFileTable).getFileRecord(...args),
  getFileInfo: (...args) => (isIOS() ? iosFileTable : dexieFileTable).getFileInfo(...args),
  upsertFileRecord: (...args) => (isIOS() ? iosFileTable : dexieFileTable).upsertFileRecord(...args),
  getAllFileNames: () => (isIOS() ? iosFileTable : dexieFileTable).getAllFileNames(),
  getFileList: () => (isIOS() ? iosFileTable : dexieFileTable).getFileList(),
  hasFiles: () => (isIOS() ? iosFileTable : dexieFileTable).hasFiles(),
  resolveFileName: (...args) => (isIOS() ? iosFileTable : dexieFileTable).resolveFileName(...args),
  renameFileRecord: (...args) => (isIOS() ? iosFileTable : dexieFileTable).renameFileRecord(...args),
  deleteFileRecord: (...args) => (isIOS() ? iosFileTable : dexieFileTable).deleteFileRecord(...args),
};