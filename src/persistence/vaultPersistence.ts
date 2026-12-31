import { KiyoIOSProvider } from "@/plugins/kiyoiosprovider";
import { withoutPasskeys } from "@/models/passkey";
import { enqueueBackup, invalidatePasskeyRequests, vaultEpoch, withVaultWrite, type VaultWrite } from "./vaultWriteQueue";
import { Capacitor } from "@capacitor/core";
import {
  createCryptoKey,
  encryptData,
  decryptData,
  importKey,
  isEncryptedKiyoVaultData,
} from "@/crypto/encryption";
import { fromBase64, toBase64 } from "@/crypto/crypto.utils";
import { registerSaveHandler } from "@/persistence/persistencePort";
import { decryptVaultData, createEncryptedVault, isKiyoFile } from "@/persistence/vaultEnvelope";
import { fileTable } from "@/database/fileTable";
import { adoptIOSVaultRevision, clearIOSVaultRevisions } from "@/database/iosFileTable";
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
import { deleteBiometricKey } from "@/plugins/deviceStatus";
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

let activeLineage = 0;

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

async function writeSnapshot(
  write: VaultWrite,
  fileName: string,
  snapshot: KiyoVaultData
): Promise<void> {
  const session = useSessionStore.getState();

  if (session.salt && !session.cryptoKey) {
    devLog.warn("[saveVault] skipped: encrypted vault is locked");
    return;
  }

  try {
    if (session.activeFileName) {
      if (!session.initialized || session.activeFileName !== fileName) throw new Error("VAULT_NOT_READY");
      const disk = await fileTable.getFileRecord(fileName);
      const encrypted = Boolean(session.cryptoKey && session.salt);
      if (!disk || disk.encrypted !== encrypted ||
          (encrypted && session.salt && disk.salt !== toBase64(session.salt))) {
        throw new Error("VAULT_CHANGED");
      }
    }
    if (session.cryptoKey && session.salt) {
      const encrypted = await encryptData(snapshot, session.cryptoKey, session.salt);
      await fileTable.upsertFileRecord(fileName, encrypted);
    } else {
      await fileTable.upsertFileRecord(fileName, { ...snapshot, accounts: snapshot.accounts.map(withoutPasskeys) });
    }
  } catch (error) {
    recordError(error, "vault-save");
    useUnsavedChangesStore.getState().markSaveFailed(mapError(error));
    throw error;
  }
  const recovered = useUnsavedChangesStore.getState().saveFailed;
  useUnsavedChangesStore.getState().markSaved();
  if (recovered) requestAutofillSync("change");

  scheduleVaultBackup(write, fileName, snapshot);
}

export function scheduleVaultBackup(write: VaultWrite, fileName: string, snapshot: KiyoVaultData): void {
  const settings = useSettingsStore.getState();
  const session = useSessionStore.getState();
  const uri = settings.autoBackupUri;
  // 참고: docs/specs/auto-backup.md 4.3
  if (
    settings.autoBackupEnabled &&
    uri &&
    session.cryptoKey &&
    session.salt &&
    Capacitor.isNativePlatform()
  ) {
    write.afterWrite(() => writeAutoBackup(fileName, snapshot, uri));
  }
}

export async function saveVault(fileName: string, snapshot: KiyoVaultData): Promise<void> {
  const { activeFileName, cryptoKey } = useSessionStore.getState();
  await withVaultWrite(async (write) => {
    const current = useSessionStore.getState();
    if (current.activeFileName !== activeFileName || current.cryptoKey !== cryptoKey) return;
    if (activeFileName && activeFileName !== fileName) throw new Error("VAULT_CHANGED");
    await writeSnapshot(write, fileName, activeFileName ? buildSnapshotFromStores(fileName) : snapshot);
  });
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
  const key = useSessionStore.getState().cryptoKey;
  void enqueueBackup(() => ensureBackupKeyWithPin(fileName, pin)).then(async (created) => {
    if (!created) return;
    const session = useSessionStore.getState();
    if (session.activeFileName !== fileName || !session.cryptoKey || session.cryptoKey !== key) return;
    try {
      await saveStoresToFile();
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
    await enqueueBackup(() => removeBackupKey(fileName));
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

  return fileData.accounts.some((a) => "passkeys" in a) ? { ...fileData, accounts: fileData.accounts.map(withoutPasskeys) } : fileData;
}

// 참고: docs/specs/vault-persistence.md FR-6
export function lockVault(reason?: LockReason): Promise<void> {
  invalidatePasskeyRequests();
  return withVaultWrite((write) => lockInside(write, reason));
}

async function lockInside(write: VaultWrite, reason?: LockReason): Promise<void> {
  activeLineage++;
  const unsaved = useUnsavedChangesStore.getState();
  if (unsaved.saveFailed) {
    try {
      await saveCurrentInside(write);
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

type SessionInput = { fileName: string; cryptoKey?: CryptoKey; salt?: Uint8Array; };

export function setupVaultSession(input: SessionInput): Promise<void> {
  invalidatePasskeyRequests();
  return withVaultWrite(() => {
    if (useSessionStore.getState().activeFileName !== input.fileName && !input.cryptoKey) {
      useAccountStore.setState({ accounts: [] });
      useTemplateStore.setState({ templates: [] });
      useMetadataStore.setState({ metadata: [] });
    }
    if (useSessionStore.getState().activeFileName !== input.fileName || input.cryptoKey) activeLineage++;
    return setupInside(input);
  });
}

async function setupInside({
  fileName,
  cryptoKey,
  salt,
}: {
  fileName: string;
  cryptoKey?: CryptoKey;
  salt?: Uint8Array;
}): Promise<void> {
  if (!cryptoKey && fileName !== useSessionStore.getState().activeFileName) {
    useSessionStore.setState({ cryptoKey: null, salt: null, initialized: false });
  }
  await useSessionStore.getState().setSession({ fileName, cryptoKey, salt });
}

export async function loadVaultToStores(decrypted: KiyoVaultData): Promise<void> {
  const accounts = useSessionStore.getState().cryptoKey ? decrypted.accounts : decrypted.accounts.map(withoutPasskeys);
  useAccountStore.getState().init(accounts);
  useTemplateStore.getState().init(decrypted.templates);
  useMetadataStore.getState().init(decrypted.metadata);
  useSessionStore.setState({ initialized: true });
}

export function activatePlaintextVault(fileName: string): Promise<void> {
  invalidatePasskeyRequests();
  return withVaultWrite(() => activatePlaintextInside(fileName));
}

async function activatePlaintextInside(fileName: string): Promise<void> {
  const info = await fileTable.getFileInfo(fileName);
  if (!info.activeFileName) throw new Error(`File not found: ${fileName}`);
  if (info.encrypted)
    throw new Error("activatePlaintextVault: vault is encrypted, use unlockVault");
  activeLineage++;
  useSessionStore.setState({ cryptoKey: null, salt: null });
  await setupInside({ fileName });
  adoptIOSVaultRevision(fileName, info.revision);
  await loadVaultToStores(info.fileData);
}

export function saveStoresToFile(): Promise<void> {
  const { activeFileName } = useSessionStore.getState();
  if (!activeFileName) return Promise.resolve();
  const lineage = activeLineage;
  return withVaultWrite(async (write) => {
    if (lineage !== activeLineage) return;
    await saveCurrentInside(write);
  });
}

async function saveCurrentInside(write: VaultWrite): Promise<void> {
  const { activeFileName } = useSessionStore.getState();
  if (activeFileName) await writeSnapshot(write, activeFileName, buildSnapshotFromStores(activeFileName));
}

export const closeDataFile = (): Promise<void> => {
  invalidatePasskeyRequests();
  return withVaultWrite(() => closeInside());
};

const closeInside = async (): Promise<void> => {
  if (Capacitor.getPlatform() === "ios") await KiyoIOSProvider.disable();
  activeLineage++;
  useUnsavedChangesStore.getState().reset();
  await useSessionStore.getState().clearSession();
  clearIOSVaultRevisions();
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
  if (Capacitor.getPlatform() === "android" || Capacitor.getPlatform() === "ios") {
    try { await deleteBiometricKey(); } catch {}
  }
};


export function unlockVaultWithBiometric(
  fileName: string,
  epoch: number,
  keyBase64: string,
): Promise<KiyoVaultData> {
  return withVaultWrite(async () => {
    const check = () => {
      const session = useSessionStore.getState();
      if (epoch !== vaultEpoch() || session.activeFileName !== fileName || session.cryptoKey) {
        throw new Error("VAULT_CHANGED");
      }
    };
    check();
    const info = await fileTable.getFileInfo(fileName);
    if (!info.encrypted || !info.salt || info.activeFileName !== fileName) {
      throw new Error("VAULT_NOT_READY");
    }
    check();
    const bytes = fromBase64(keyBase64);
    let key: CryptoKey;
    try {
      key = await importKey(bytes, "AES-GCM", ["encrypt", "decrypt"]);
    } finally {
      bytes.fill(0);
    }
    const decrypted = await decryptData(info.fileData, key);
    adoptIOSVaultRevision(fileName, info.revision);
    check();
    activeLineage++;
    useSessionStore.setState({ cryptoKey: key, salt: info.salt, lockReason: null });
    await loadVaultToStores(decrypted);
    requestAutofillSync("open");
    return decrypted;
  });
}

export function unlockVault(fileName: string, pin: string): Promise<KiyoVaultData | null> {
  invalidatePasskeyRequests();
  return withVaultWrite(() => unlockInside(fileName, pin));
}

async function unlockInside(
  fileName: string,
  pin: string
): Promise<KiyoVaultData | null> {
  if (!fileName) {
    throw new Error("File name is required for unlock");
  }
  const { encrypted, fileData, salt, revision } = await fileTable.getFileInfo(fileName);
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
    activeLineage++;
    adoptIOSVaultRevision(fileName, revision);
    await setupInside({ fileName, cryptoKey, salt });
    await loadVaultToStores(decrypted);
    ensureBackupKeyAndBackup(fileName, pin);
    requestAutofillSync("open");
    return decrypted;
  } else {
    activeLineage++;
    useSessionStore.setState({ cryptoKey: null, salt: null });
    adoptIOSVaultRevision(fileName, revision);
    await setupInside({ fileName });
    const plain = { ...fileData, accounts: fileData.accounts.map(withoutPasskeys) };
    await loadVaultToStores(plain);
    requestAutofillSync("open");
    return plain;
  }
};

export function createDataFile(fileName: string, pin?: string): Promise<KiyoVaultData> {
  invalidatePasskeyRequests();
  return withVaultWrite((write) => createInside(write, fileName, pin));
}

const createInside = async (
  write: VaultWrite,
  fileName: string,
  pin?: string
): Promise<KiyoVaultData> => {
  const normalizedFileName = normalizeDataFileName(fileName);
  const resolvedFileName = await fileTable.resolveFileName(normalizedFileName);
  const templates = BUILTIN_TEMPLATES.map(
    (t, i) => ({ ...t, id: String(i + 1), createdAt: Date.now(), updatedAt: Date.now() })
  );
  const metadata: FileMetadata[] = [{ id: 1, version: APP_VERSION, createdAt: Date.now() }];
  const base: KiyoVaultData = {
    version: 1, fileName: resolvedFileName, updatedAt: Date.now(), templates, metadata,
    accounts: import.meta.env.DEV && !import.meta.env.VITE_E2E ? devAccounts : [],
  };
  const material = pin ? await createCryptoKey(pin) : null;
  const payload = material ? await encryptData(base, material.key, material.salt) : base;
  await fileTable.upsertFileRecord(resolvedFileName, payload);
  activeLineage++;
  useSettingsStore.getState().setPasskeyEnabled(resolvedFileName, true);
  useSettingsStore.getState().setAutofillEnabled(resolvedFileName, false);
  await setupInside({ fileName: resolvedFileName, cryptoKey: material?.key, salt: material?.salt });
  await loadVaultToStores(base);
  if (pin) {
    await resetBackupKeyForNewVault(resolvedFileName, pin);
    scheduleVaultBackup(write, resolvedFileName, base);
  }
  requestAutofillSync("open");
  return base;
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
  const lineage = activeLineage;
  const data = await withVaultWrite(async () => {
    if (lineage !== activeLineage || !useSessionStore.getState().activeFileName) {
      throw new Error("VAULT_CHANGED");
    }
    return buildSnapshotFromStores(fileName);
  });
  if (exportPassword) {
    const encrypted = await encryptExportData(data, exportPassword);
    await exportBackupFile(fileName, encrypted);
  } else {
    const plain = { ...data, accounts: data.accounts.map(withoutPasskeys) };
    await exportBackupFile(fileName, plain);
    return plain;
  }
  return data;
};

export const openImportedDataFile = async (
  data: string,
  pin: string,
  fileName: string,
  backupPassword?: string
): Promise<KiyoVaultData> => {
  invalidatePasskeyRequests();
  const opened = await withVaultWrite(async (write) => {
    const result = await importDataFile(write, data, pin, fileName, backupPassword);
    useSettingsStore.getState().setPasskeyEnabled(result.fileName, true);
    return result;
  });
  useSettingsStore.getState().setAutofillEnabled(opened.fileName, false);
  requestAutofillSync("open");
  return opened;
};

const importDataFile = async (
  write: VaultWrite,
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
    await fileTable.upsertFileRecord(resolvedFileName, encryptedVaultData);
    activeLineage++;
    await setupInside({ fileName: resolvedFileName, cryptoKey: restoredKey, salt: restoredSalt });
    await loadVaultToStores(restored);
    await resetBackupKeyForNewVault(resolvedFileName, pin);
    await saveCurrentInside(write);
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
    await fileTable.upsertFileRecord(resolvedFileName, encryptedVaultData);
    activeLineage++;
    await setupInside({ fileName: resolvedFileName, cryptoKey: restoredKey, salt: restoredSalt });
    await loadVaultToStores(restored);
    await resetBackupKeyForNewVault(resolvedFileName, pin);
    await saveCurrentInside(write);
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
    const plain = { ...parsedData, accounts: parsedData.accounts.map(withoutPasskeys) };
    await fileTable.upsertFileRecord(resolvedFileName, plain);
    activeLineage++;
    await setupInside({ fileName: resolvedFileName });
    await loadVaultToStores(plain);
    return { ...plain, fileName: resolvedFileName };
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

  await fileTable.upsertFileRecord(resolvedFileName, parsedData);
  activeLineage++;
  await setupInside({ fileName: resolvedFileName, cryptoKey: key, salt });
  await loadVaultToStores(decrypted);
  await resetBackupKeyForNewVault(resolvedFileName, pin);
  await saveCurrentInside(write);
  return { ...decrypted, fileName: resolvedFileName };
};

export function deleteVault(fileName: string): Promise<void> {
  if (useSessionStore.getState().activeFileName === fileName) invalidatePasskeyRequests();
  return withVaultWrite(() => deleteInside(fileName));
}

const deleteInside = async (fileName: string): Promise<void> => {
  await fileTable.deleteFileRecord(fileName);
  useSettingsStore.getState().setPasskeyEnabled(fileName, true);
  if (useSessionStore.getState().activeFileName === fileName) await closeInside();
  useSettingsStore.getState().setAutofillEnabled(fileName, false);
  try {
    await enqueueBackup(() => removeBackupKey(fileName));
  } catch (error) {
    devLog.warn(
      "[autoBackup] backup key removal on delete failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
};

export function changePin(fileName: string, newPin: string): Promise<void> {
  invalidatePasskeyRequests();
  return withVaultWrite((write) => changePinInside(write, fileName, newPin));
}

const changePinInside = async (
  write: VaultWrite,
  fileName: string,
  newPin: string
): Promise<void> => {
  if (!fileName || useSessionStore.getState().activeFileName !== fileName) {
    throw new Error("활성 데이터 파일이 없습니다.");
  }
  const { key: newKey, salt: newSalt } = await createCryptoKey(newPin);
  const snapshot = buildSnapshotFromStores(fileName);
  try {
    const encrypted = await encryptData(snapshot, newKey, newSalt);
    await fileTable.upsertFileRecord(fileName, encrypted);
  } catch (error) {
    useUnsavedChangesStore.getState().markSaveFailed(mapError(error));
    throw error;
  }
  await setupInside({ fileName, cryptoKey: newKey, salt: newSalt });
  try {
    await enqueueBackup(() => rotateBackupKeyForNewPin(fileName, newPin));
  } catch (error) {
    devLog.warn(
      "[autoBackup] backup key rotation failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  useUnsavedChangesStore.getState().markSaved();
  scheduleVaultBackup(write, fileName, snapshot);
};

export function renameVault(newName: string): Promise<string> {
  const old = useSessionStore.getState().activeFileName;
  invalidatePasskeyRequests();
  return withVaultWrite((write) => renameInside(write, old, newName));
}

const renameInside = async (write: VaultWrite, oldFileName: string | null, newName: string): Promise<string> => {
  if (!oldFileName || oldFileName !== useSessionStore.getState().activeFileName) {
    throw new Error("활성 데이터 파일이 없습니다.");
  }
  const newFileName = normalizeDataFileName(newName);
  if (newFileName === oldFileName) return oldFileName;

  await fileTable.renameFileRecord(oldFileName, newFileName);
  useSettingsStore.getState().renamePasskeyFile(oldFileName, newFileName);
  const oldSession = useSessionStore.getState();
  await setupInside({ fileName: newFileName, cryptoKey: oldSession.cryptoKey ?? undefined, salt: oldSession.salt ?? undefined });
  useSessionStore.setState({ initialized: oldSession.initialized });
  useSettingsStore.getState().renameAutofillFile(oldFileName, newFileName);
  const { autofillSource, setAutofillState } = useSessionStore.getState();
  if (autofillSource === oldFileName) setAutofillState({ autofillSource: newFileName });
  try {
    await enqueueBackup(() => moveBackupKey(oldFileName, newFileName));
  } catch (error) {
    devLog.warn(
      "[autoBackup] backup key move failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  try {
    await saveCurrentInside(write);
  } catch (error) {
    devLog.warn(
      "[renameVault] save after rename failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  return newFileName;
};

registerSaveHandler(saveStoresToFile);
