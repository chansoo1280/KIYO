import { Capacitor } from "@capacitor/core";
import {
  createCryptoKey,
  encryptData,
  isEncryptedKiyoVaultData,
} from "@/crypto/encryption";
import { fromBase64 } from "@/crypto/crypto.utils";
import { registerSaveHandler } from "@/persistence/persistencePort";
import { decryptVaultData, createEncryptedVault, isKiyoFile } from "@/persistence/vaultEnvelope";
import { fileTable } from "@/database/fileTable";
import {
  exportBackupFile,
  normalizeDataFileName,
  writeBackupToUri,
} from "@/files/externalFile";
import {
  FileStorageError,
  FileStorageErrorCode,
} from "@/database/fileStorage.error";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { useMetadataStore } from "@/store/metadataStore";
import { useSessionStore, type LockReason } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import type { KiyoVaultData, FileMetadata } from "@/models/vault";
import { APP_VERSION } from "@/constants/appVersion";
import { recordError } from "@/errorLog";
import { devAccounts } from "@/constants/devAccounts";
import { BUILTIN_TEMPLATES } from "@/constants/builtinTemplates";
import { clearAutofillOnClose } from "@/persistence/autofillSync";
import { requestAutofillSync } from "@/persistence/autofillSyncPort";
import { KiyoSecureKey } from "@/plugins/kiyosecurekey";
import { KiyoClipboard } from "@/plugins/kiyoclipboard";
import {
  decryptBackupData,
  encryptBackupData,
  isEncryptedKiyoBackupData,
} from "@/crypto/backupEncryption";
import {
  clearBackupKeyCache,
  ensureBackupKeyWithPin,
  getBackupKey,
  getBackupPasswordSetAt,
  moveBackupKey,
  removeBackupKey,
  rotateBackupKeyForNewPin,
} from "@/persistence/backupSecrets";
import {
  checkAutoBackupPassword,
  disableAutoBackup,
  markBackupRotated,
  resetBackupRotation,
  shouldRotateBackup,
  stripBackupGenerationSuffix,
} from "@/persistence/autoBackup";
import { BACKUP_KDF_ITERATIONS } from "@/crypto/backupEncryption";
import {
  decryptExportData,
  encryptExportData,
  isEncryptedKiyoExportData,
  isValidExportPassword,
} from "@/crypto/exportEncryption";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { mapError } from "@/utils/mapError";
import { devLog } from "@/utils/devLog";

export function buildSnapshotFromStores(fileName: string): KiyoVaultData {
  return {
    version: 1,
    fileName,
    updatedAt: Date.now(),
    accounts: useAccountStore.getState().getAll(),
    templates: useTemplateStore.getState().getAll(),
    metadata: useMetadataStore.getState().getAll(),
  };
}

export async function saveVault(
  fileName: string,
  snapshot: KiyoVaultData
): Promise<void> {
  const session = useSessionStore.getState();
  const settings = useSettingsStore.getState();

  if (session.salt && !session.cryptoKey) {
    devLog.warn("[saveVault] skipped: encrypted vault is locked");
    return;
  }

  try {
    if (session.cryptoKey && session.salt) {
      const encrypted = await encryptData(snapshot, session.cryptoKey, session.salt);
      await fileTable.upsertFileRecord(fileName, encrypted);
    } else {
      await fileTable.upsertFileRecord(fileName, snapshot);
    }
  } catch (error) {
    recordError(error, "vault-save");
    useUnsavedChangesStore.getState().markSaveFailed(mapError(error));
    throw error;
  }
  const recovered = useUnsavedChangesStore.getState().saveFailed;
  useUnsavedChangesStore.getState().markSaved();
  if (recovered) requestAutofillSync("change");

  // 참고: docs/specs/auto-backup.md 4.3
  if (
    settings.autoBackupEnabled &&
    settings.autoBackupUri &&
    session.cryptoKey &&
    session.salt &&
    Capacitor.isNativePlatform()
  ) {
    await writeAutoBackup(fileName, snapshot, settings.autoBackupUri);
  }
}

async function writeAutoBackup(
  fileName: string,
  snapshot: KiyoVaultData,
  uri: string
): Promise<void> {
  const status = useAutoBackupStatusStore.getState();
  try {
    const backupKey = await getBackupKey(fileName);
    if (!backupKey) {
      if (!(await checkAutoBackupPassword())) {
        status.setStatus("idle");
        devLog.warn("[autoBackup] skipped: no backup key for this vault yet");
      }
      return;
    }
    const backupFile = await encryptBackupData(
      snapshot,
      backupKey.keyBytes,
      backupKey.salt,
      BACKUP_KDF_ITERATIONS,
      await getBackupPasswordSetAt().catch(() => null)
    );
    const rotate = shouldRotateBackup(fileName);
    const result = await writeBackupToUri(uri, backupFile, fileName, { rotate });
    if (result.success) {
      if (rotate) markBackupRotated(fileName);
      status.setStatus("ok");
      return;
    }
    devLog.warn("[autoBackup] writeBackupToUri failed:", result.errorCode, result.errorMessage ?? "");
    recordError({ errorCode: result.errorCode ?? "WRITE_FAILED" }, "auto-backup");
    if (result.errorCode === "PERMISSION_REVOKED") {
      await disableAutoBackup("permissionRevoked");
      return;
    }
    if (result.errorCode === "NO_SPACE") {
      status.setStatus("noSpace", result.errorMessage ?? null);
      return;
    }
    status.setStatus("failed", result.errorMessage ?? result.errorCode ?? null);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    devLog.warn("[autoBackup] backup failed:", message);
    recordError(error, "auto-backup");
    status.setStatus("failed", message);
  }
}

function ensureBackupKeyAndBackup(fileName: string, pin: string): void {
  void ensureBackupKeyWithPin(fileName, pin).then(async (created) => {
    if (!created) return;
    const session = useSessionStore.getState();
    if (session.activeFileName !== fileName || !session.cryptoKey) return;
    try {
      await saveVault(fileName, buildSnapshotFromStores(fileName));
    } catch (error) {
      devLog.warn(
        "[autoBackup] backup after key creation failed:",
        error instanceof Error ? error.message : String(error)
      );
    }
  });
}

async function resetBackupKeyForNewVault(fileName: string, pin: string): Promise<void> {
  try {
    await removeBackupKey(fileName);
  } catch (error) {
    devLog.warn(
      "[autoBackup] stale backup key removal failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  ensureBackupKeyAndBackup(fileName, pin);
}

export async function loadVault(
  fileName: string
): Promise<KiyoVaultData | null> {
  const { encrypted, fileData } = await fileTable.getFileInfo(fileName);
  if (!fileData) {
    return null;
  }

  if (encrypted) {
    return null;
  }

  return fileData as KiyoVaultData;
}

// 참고: docs/specs/vault-persistence.md FR-6
export async function lockVault(reason?: LockReason): Promise<void> {
  const unsaved = useUnsavedChangesStore.getState();
  if (unsaved.saveFailed) {
    try {
      await saveStoresToFile();
    } catch {
    }
    if (useUnsavedChangesStore.getState().saveFailed) {
      useUnsavedChangesStore.getState().markLostOnLock();
    }
  }
  await useSessionStore.getState().clearCryptoKey(reason);
  useSessionStore.setState({ initialized: false });
  useAccountStore.setState({ accounts: [] });
  useTemplateStore.setState({ templates: [] });
  useMetadataStore.setState({ metadata: [] });
  clearBackupKeyCache();
  resetBackupRotation();
  try {
    await KiyoClipboard.clear();
  } catch {
  }
}

export async function setupVaultSession({
  fileName,
  cryptoKey,
  salt,
}: {
  fileName: string;
  cryptoKey?: CryptoKey;
  salt?: Uint8Array;
}): Promise<void> {
  await useSessionStore.getState().setSession({ fileName, cryptoKey, salt });
}

export async function loadVaultToStores(decrypted: KiyoVaultData): Promise<void> {
  useAccountStore.getState().init(decrypted.accounts);
  useTemplateStore.getState().init(decrypted.templates);
  useMetadataStore.getState().init(decrypted.metadata);
  useSessionStore.setState({ initialized: true });
}

export async function activatePlaintextVault(fileName: string): Promise<void> {
  const info = await fileTable.getFileInfo(fileName);
  if (!info.activeFileName) throw new Error(`File not found: ${fileName}`);
  if (info.encrypted)
    throw new Error("activatePlaintextVault: vault is encrypted, use unlockVault");
  await useSessionStore.getState().setSession({ fileName });
  await loadVaultToStores(info.fileData);
}

export async function saveStoresToFile(): Promise<void> {
  const session = useSessionStore.getState();
  if (!session.activeFileName) return;
  const data = buildSnapshotFromStores(session.activeFileName);
  await saveVault(session.activeFileName, data);
}

export const closeDataFile = async (): Promise<void> => {
  useUnsavedChangesStore.getState().reset();
  await useSessionStore.getState().clearSession();
  clearBackupKeyCache();
  resetBackupRotation();
  try {
    await KiyoClipboard.clear();
  } catch {
  }
  useAccountStore.getState().clearAccounts();
  useTemplateStore.getState().clearTemplates();
  useMetadataStore.getState().clearMetadata();
  await clearAutofillOnClose();
  if (Capacitor.getPlatform() === "android") {
    try { await KiyoSecureKey.deleteKey(); } catch {}
  }
};


export async function unlockVault(
  fileName: string,
  pin: string
): Promise<KiyoVaultData | null> {
  if (!fileName) {
    throw new Error("File name is required for unlock");
  }
  const { encrypted, fileData, salt } = await fileTable.getFileInfo(fileName);
  if (!fileData) {
    throw new Error(`File not found: ${fileName}`);
  }
  if (encrypted) {
    if (!salt) {
      throw new Error(`Salt missing for encrypted file: ${fileName}`);
    }
    const { decryptedVaultData: decrypted, cryptoKey } = await decryptVaultData(
      fileData,
      pin,
      salt
    );
    await setupVaultSession({ fileName, cryptoKey, salt });
    await loadVaultToStores(decrypted);
    ensureBackupKeyAndBackup(fileName, pin);
    requestAutofillSync("open");
    return decrypted;
  } else {
    await setupVaultSession({ fileName });
    await loadVaultToStores(fileData);
    requestAutofillSync("open");
    return fileData;
  }
};

export const createDataFile = async (
  fileName: string,
  pin?: string
): Promise<KiyoVaultData> => {
  const normalizedFileName = normalizeDataFileName(fileName);
  const resolvedFileName = await fileTable.resolveFileName(normalizedFileName);
  const builtinTemplates = BUILTIN_TEMPLATES.map(
    (t, i) => ({ ...t, id: String(i + 1), createdAt: Date.now(), updatedAt: Date.now() })
  );
  const initialAccounts =
    import.meta.env.DEV && !import.meta.env.VITE_E2E
      ? devAccounts
      : [];
  useSettingsStore.getState().setAutofillEnabled(resolvedFileName, false);
  const initialMetadata: FileMetadata[] = [
    { id: 1, version: APP_VERSION, createdAt: Date.now() },
  ];
  useTemplateStore.getState().init(builtinTemplates);
  useAccountStore.getState().init(initialAccounts);
  useMetadataStore.getState().init(initialMetadata);
  useSessionStore.setState({ initialized: true });
  if (pin) {
    const { key: cryptoKey, salt } = await createCryptoKey(pin);
    await setupVaultSession({ fileName: resolvedFileName, cryptoKey, salt });
    const baseData: KiyoVaultData = {
      version: 1,
      fileName: resolvedFileName,
      updatedAt: Date.now(),
      accounts: initialAccounts,
      templates: builtinTemplates,
      metadata: initialMetadata,
    };
    const encryptedVaultData = await encryptData(baseData, cryptoKey, salt);
    await fileTable.upsertFileRecord(resolvedFileName, encryptedVaultData);
    await resetBackupKeyForNewVault(resolvedFileName, pin);
    await saveStoresToFile();
    requestAutofillSync("open");
    return baseData;
  } else {
    await setupVaultSession({ fileName: resolvedFileName });
    const baseData: KiyoVaultData = {
      version: 1,
      fileName: resolvedFileName,
      updatedAt: Date.now(),
      accounts: initialAccounts,
      templates: builtinTemplates,
      metadata: initialMetadata,
    };
    await fileTable.upsertFileRecord(resolvedFileName, baseData);
    requestAutofillSync("open");
    return baseData;
  }
};

export const backupDataFile = async (
  fileName: string,
  exportPassword?: string
): Promise<KiyoVaultData> => {
  const session = useSessionStore.getState();
  if (!session.activeFileName) throw new Error("활성 데이터 파일이 없습니다.");
  if (exportPassword && !isValidExportPassword(exportPassword)) {
    throw FileStorageError.create(
      FileStorageErrorCode.INVALID_PIN,
      "내보내기 비밀번호 길이 오류",
      { operation: "backupDataFile" }
    );
  }
  const data = buildSnapshotFromStores(fileName);
  if (exportPassword) {
    const encrypted = await encryptExportData(data, exportPassword);
    await exportBackupFile(fileName, encrypted);
  } else {
    await exportBackupFile(fileName, data);
  }
  return data;
};

export const openImportedDataFile = async (
  data: string,
  pin: string,
  fileName: string,
  backupPassword?: string
): Promise<KiyoVaultData> => {
  const opened = await importDataFile(data, pin, fileName, backupPassword);
  useSettingsStore.getState().setAutofillEnabled(opened.fileName, false);
  requestAutofillSync("open");
  return opened;
};

const importDataFile = async (
  data: string,
  pin: string,
  fileName: string,
  backupPassword?: string
): Promise<KiyoVaultData> => {
  let parsedData: unknown;
  try {
    parsedData = JSON.parse(data);
  } catch (error) {
    throw FileStorageError.create(
      FileStorageErrorCode.INVALID_FILE_FORMAT,
      "JSON 파싱 실패",
      { operation: "openImportedDataFile", originalError: error instanceof Error ? error : undefined }
    );
  }

  if (!fileName || typeof fileName !== "string") {
    throw FileStorageError.create(
      FileStorageErrorCode.INVALID_FILE_FORMAT,
      "파일 이름이 필요합니다",
      { operation: "openImportedDataFile" }
    );
  }

  const normalizedFileName = normalizeDataFileName(stripBackupGenerationSuffix(fileName));
  const resolvedFileName = await fileTable.resolveFileName(normalizedFileName);

  if (isEncryptedKiyoExportData(parsedData)) {
    let restored: KiyoVaultData;
    try {
      restored = await decryptExportData(parsedData, pin);
    } catch (cryptoError) {
      throw FileStorageError.create(
        FileStorageErrorCode.EXPORT_CREDENTIALS_MISMATCH,
        "내보내기 비밀번호 불일치",
        {
          operation: "openImportedDataFile",
          originalError: cryptoError instanceof Error ? cryptoError : undefined,
        }
      );
    }
    if (!isKiyoFile(restored)) {
      throw FileStorageError.create(
        FileStorageErrorCode.INVALID_FILE_FORMAT,
        "is not KiyoFile",
        { operation: "openImportedDataFile" }
      );
    }
    const { encryptedVaultData, cryptoKey: restoredKey, salt: restoredSalt } =
      await createEncryptedVault(restored, pin);
    await setupVaultSession({ fileName: resolvedFileName, cryptoKey: restoredKey, salt: restoredSalt });
    await loadVaultToStores(restored);
    await fileTable.upsertFileRecord(resolvedFileName, encryptedVaultData);
    await resetBackupKeyForNewVault(resolvedFileName, pin);
    await saveStoresToFile();
    return { ...restored, fileName: resolvedFileName };
  }

  if (isEncryptedKiyoBackupData(parsedData)) {
    if (!backupPassword) {
      throw FileStorageError.create(
        FileStorageErrorCode.BACKUP_PASSWORD_REQUIRED,
        "자동백업 비밀번호 필요",
        { operation: "openImportedDataFile" }
      );
    }
    let restored: KiyoVaultData;
    try {
      restored = await decryptBackupData(parsedData, pin, backupPassword);
    } catch (cryptoError) {
      throw FileStorageError.create(
        FileStorageErrorCode.BACKUP_CREDENTIALS_MISMATCH,
        "PIN 또는 자동백업 비밀번호 불일치",
        {
          operation: "openImportedDataFile",
          originalError: cryptoError instanceof Error ? cryptoError : undefined,
        }
      );
    }
    if (!isKiyoFile(restored)) {
      throw FileStorageError.create(
        FileStorageErrorCode.INVALID_FILE_FORMAT,
        "is not KiyoFile",
        { operation: "openImportedDataFile" }
      );
    }
    const { encryptedVaultData, cryptoKey: restoredKey, salt: restoredSalt } =
      await createEncryptedVault(restored, pin);
    await setupVaultSession({ fileName: resolvedFileName, cryptoKey: restoredKey, salt: restoredSalt });
    await loadVaultToStores(restored);
    await fileTable.upsertFileRecord(resolvedFileName, encryptedVaultData);
    await resetBackupKeyForNewVault(resolvedFileName, pin);
    await saveStoresToFile();
    return { ...restored, fileName: resolvedFileName };
  }

  if (!isEncryptedKiyoVaultData(parsedData)) {
    if (!isKiyoFile(parsedData)) {
      throw FileStorageError.create(
        FileStorageErrorCode.INVALID_FILE_FORMAT,
        "is not KiyoFile",
        { operation: "openImportedDataFile" }
      );
    }
    await setupVaultSession({ fileName: resolvedFileName });
    await loadVaultToStores(parsedData);
    await fileTable.upsertFileRecord(resolvedFileName, parsedData);
    return { ...parsedData, fileName: resolvedFileName };
  }

  if (!parsedData.salt || typeof parsedData.salt !== "string") {
    throw FileStorageError.create(
      FileStorageErrorCode.INVALID_SALT,
      "암호화된 파일 이지만 salt가 없음",
      { operation: "openImportedDataFile" }
    );
  }

  const salt = fromBase64(parsedData.salt);
  if (salt.byteLength !== 16) {
    throw FileStorageError.create(
      FileStorageErrorCode.INVALID_SALT,
      "유효하지 않은 salt",
      { operation: "openImportedDataFile" }
    );
  }

  const { decryptedVaultData: decrypted, cryptoKey: key } = await decryptVaultData(
    parsedData,
    pin,
    salt
  );

  if (!isKiyoFile(decrypted)) {
    throw FileStorageError.create(
      FileStorageErrorCode.INVALID_FILE_FORMAT,
      "is not KiyoFile",
      { operation: "openImportedDataFile" }
    );
  }

  await setupVaultSession({ fileName: resolvedFileName, cryptoKey: key, salt });
  await loadVaultToStores(decrypted);
  await fileTable.upsertFileRecord(resolvedFileName, parsedData);
  await resetBackupKeyForNewVault(resolvedFileName, pin);
  await saveStoresToFile();
  return { ...decrypted, fileName: resolvedFileName };
};

export const deleteVault = async (fileName: string): Promise<void> => {
  await fileTable.deleteFileRecord(fileName);
  useSettingsStore.getState().setAutofillEnabled(fileName, false);
  try {
    await removeBackupKey(fileName);
  } catch (error) {
    devLog.warn(
      "[autoBackup] backup key removal on delete failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
};

export const changePin = async (
  fileName: string,
  newPin: string
): Promise<void> => {
  if (!fileName) {
    throw new Error("활성 데이터 파일이 없습니다.");
  }
  const { key: newKey, salt: newSalt } = await createCryptoKey(newPin);
  await setupVaultSession({ fileName, cryptoKey: newKey, salt: newSalt });
  try {
    await rotateBackupKeyForNewPin(fileName, newPin);
  } catch (error) {
    devLog.warn(
      "[autoBackup] backup key rotation failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  await saveStoresToFile();
};

export const renameVault = async (newName: string): Promise<string> => {
  const oldFileName = useSessionStore.getState().activeFileName;
  if (!oldFileName) {
    throw new Error("활성 데이터 파일이 없습니다.");
  }
  const newFileName = normalizeDataFileName(newName);
  if (newFileName === oldFileName) return oldFileName;

  await fileTable.renameFileRecord(oldFileName, newFileName);
  await setupVaultSession({ fileName: newFileName });
  useSettingsStore.getState().renameAutofillFile(oldFileName, newFileName);
  const { autofillSource, setAutofillState } = useSessionStore.getState();
  if (autofillSource === oldFileName) setAutofillState({ autofillSource: newFileName });
  try {
    await moveBackupKey(oldFileName, newFileName);
  } catch (error) {
    devLog.warn(
      "[autoBackup] backup key move failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  await saveStoresToFile();
  return newFileName;
};

async function handleSave(): Promise<void> {
  const session = useSessionStore.getState();
  if (!session.activeFileName) return;

  const snapshot = buildSnapshotFromStores(session.activeFileName);
  await saveVault(session.activeFileName, snapshot);
}

registerSaveHandler(handleSave);
