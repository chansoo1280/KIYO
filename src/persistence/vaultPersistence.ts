import { Capacitor } from "@capacitor/core";
import {
  createCryptoKey,
  encryptData,
  isEncryptedKiyoVaultData,
} from "@/crypto/encryption";
import { fromBase64 } from "@/crypto/crypto.utils";
import { registerSaveHandler } from "@/persistence/persistencePort";
import { decryptVaultData, createEncryptedVault, isKiyoFile } from "@/database/fileStorage";
import { fileTable } from "@/database/fileTable";
import {
  exportBackupFile,
  normalizeDataFileName,
  writeBackupToUri,
} from "@/database/fileExport";
import {
  FileStorageError,
  FileStorageErrorCode,
} from "@/database/fileStorage.error";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { useMetadataStore } from "@/store/metadataStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import type { KiyoVaultData, FileMetadata } from "@/models/vault";
import { APP_VERSION } from "@/constants/appVersion";
import { devAccounts } from "@/constants/devAccounts";
import { BUILTIN_TEMPLATES } from "@/constants/builtinTemplates";
import { KiyoAutofill } from "@/plugins/kiyautofill";
import { SecureKey } from "@/plugins/kiyosecurekey";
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
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";

/**
 * Vault Persistence Coordinator (실제 구현)
 * Store 계층과 FileStorage 계층 사이를 중재하는 조정 계층.
 *
 * 헌법 제약:
 * - Store는 FileStorage를 직접 import하거나 호출하지 않음 (persistencePort만 의존)
 * - FileStorage는 Store를 직접 import하거나 호출하지 않음
 * - Store와 FileStorage 간의 모든 상호작용은 이 Coordinator를 통해 수행
 * - 암호화 키(cryptoKey)는 메모리(SecuritySession)에만 보관, 디스크 persist 금지
 * - 볼트 데이터는 KiyoVaultData 전체 객체를 하나의 AES-GCM 블록으로 암호화
 */

/**
 * 각 스토어의 현재 상태를 KiyoVaultData 스냅샷으로 구성한다.
 * 순수 함수: 부작용 없음.
 */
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

/**
 * 볼트 스냅샷을 Dexie IndexedDB에 암호화하여 저장한다.
 * sessionStore의 cryptoKey/salt가 있으면 AES-GCM로 암호화하고,
 * 없으면 평문으로 저장한다.
 * autoBackup이 켜져 있고 SAF URI가 있으면 외부 백업 파일에도 미러링한다.
 */
export async function saveVault(
  fileName: string,
  snapshot: KiyoVaultData
): Promise<void> {
  const session = useSessionStore.getState();
  const settings = useSettingsStore.getState();

  if (session.cryptoKey && session.salt) {
    const encrypted = await encryptData(snapshot, session.cryptoKey, session.salt);
    await fileTable.upsertFileRecord(fileName, encrypted);
  } else {
    await fileTable.upsertFileRecord(fileName, snapshot);
  }

  // 자동백업: 암호화 볼트 + 사용자 선택 SAF URI가 있을 때만 미러링.
  // 백업 파일은 PIN + 자동백업 비밀번호로 만든 별도 키로 암호화한다(볼트 파일과 다름).
  // 백업 실패는 볼트 저장을 실패로 만들지 않는다(docs/specs/auto-backup.md).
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
      // 키는 PIN을 입력받을 때 만든다. 비밀번호 자체가 없으면 Keystore 값이 사라진 것(미결 이슈 8).
      if (!(await checkAutoBackupPassword())) {
        console.warn("[autoBackup] skipped: no backup key for this vault yet");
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
    // 잠금 해제 후 이 볼트의 첫 백업 때만 이전 세대를 민다(미결 이슈 7).
    const rotate = shouldRotateBackup(fileName);
    const result = await writeBackupToUri(uri, backupFile, fileName, { rotate });
    if (result.success) {
      if (rotate) markBackupRotated(fileName);
      status.setStatus("ok");
      return;
    }
    console.warn("[autoBackup] writeBackupToUri failed:", result.errorCode, result.errorMessage ?? "");
    if (result.errorCode === "PERMISSION_REVOKED") {
      // 폴더 권한이 사라짐: 해제와 같게 처리하고 다음에 한 번 안내한다(미결 이슈 3).
      await disableAutoBackup("permissionRevoked");
      return;
    }
    status.setStatus("failed", result.errorMessage ?? result.errorCode ?? null);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("[autoBackup] backup failed:", message);
    status.setStatus("failed", message);
  }
}

/**
 * PIN을 아는 지금 자동백업 키를 (없으면) 만들고, 새로 만들었으면 바로 백업 파일을 다시 쓴다(미결 이슈 2, 4).
 * 백그라운드로 돌리며 잠금 해제/생성/복원을 막지 않는다.
 * 키를 만드는 사이 다른 볼트로 바꿨거나 잠갔으면 백업은 건너뛴다(그 볼트는 다음 저장 때 써진다).
 */
function ensureBackupKeyAndBackup(fileName: string, pin: string): void {
  void ensureBackupKeyWithPin(fileName, pin).then(async (created) => {
    if (!created) return;
    const session = useSessionStore.getState();
    if (session.activeFileName !== fileName || !session.cryptoKey) return;
    try {
      await saveVault(fileName, buildSnapshotFromStores(fileName));
    } catch (error) {
      console.warn(
        "[autoBackup] backup after key creation failed:",
        error instanceof Error ? error.message : String(error)
      );
    }
  });
}

/**
 * 새 볼트/복원처럼 같은 이름을 새로 쓰는 경우: 남아 있던 같은 이름의 키(지운 볼트의 키 등)를 먼저 지우고
 * 입력받은 PIN으로 새로 만든다(미결 이슈 1, 4).
 */
async function resetBackupKeyForNewVault(fileName: string, pin: string): Promise<void> {
  try {
    await removeBackupKey(fileName);
  } catch (error) {
    console.warn(
      "[autoBackup] stale backup key removal failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  ensureBackupKeyAndBackup(fileName, pin);
}

/**
 * Dexie IndexedDB에서 볼트 데이터를 읽어온다.
 * 파일이 없으면 null을 반환한다.
 */
export async function loadVault(
  fileName: string
): Promise<KiyoVaultData | null> {
  const { encrypted, fileData } = await fileTable.getFileInfo(fileName);
  if (!fileData) {
    return null;
  }

  if (encrypted) {
    // 암호화된 파일은 PIN 기반 복호화가 필요하므로 unlockVault를 사용해야 함
    return null;
  }

  return fileData as KiyoVaultData;
}

/**
 * 현재 볼트의 잠금을 설정한다. 암호화 키를 메모리에서 제거한다.
 */
export async function lockVault(): Promise<void> {
  await useSessionStore.getState().clearCryptoKey();
  clearBackupKeyCache();
  resetBackupRotation();
  // 잠금 시 KIYO가 복사해 둔 값이 클립보드에 남아 있으면 바로 지운다.
  try {
    await KiyoClipboard.clear();
  } catch {
    // 플러그인이 없거나 클립보드 접근이 막혀도 잠금은 계속 진행한다.
  }
}

/**
 * 3단계: 세션 스토어에 볼트 정보 저장 (cryptoKey, salt, fileName)
 */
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

// db.files → 스토어 (read only, vault 활성화 시점)
export async function loadVaultToStores(decrypted: KiyoVaultData): Promise<void> {
  useAccountStore.getState().init(decrypted.accounts);
  useTemplateStore.getState().init(decrypted.templates);
  useMetadataStore.getState().init(decrypted.metadata);
  useSessionStore.setState({ initialized: true });
}

// 평문 vault 활성화 wrapper (Home plaintext 진입점)
export async function activatePlaintextVault(fileName: string): Promise<void> {
  const info = await fileTable.getFileInfo(fileName);
  if (!info.activeFileName) throw new Error(`File not found: ${fileName}`);
  if (info.encrypted)
    throw new Error("activatePlaintextVault: vault is encrypted, use unlockVault");
  await useSessionStore.getState().setSession({ fileName });
  await loadVaultToStores(info.fileData);
}

// 스토어 → db.files (write only, mutation 발생 시)
export async function saveStoresToFile(): Promise<void> {
  const session = useSessionStore.getState();
  if (!session.activeFileName) return; // no-op
  const data = buildSnapshotFromStores(session.activeFileName);
  await saveVault(session.activeFileName, data);
}

export const closeDataFile = async (): Promise<void> => {
  await useSessionStore.getState().clearSession();
  clearBackupKeyCache();
  resetBackupRotation();
  useAccountStore.getState().clearAccounts();
  useTemplateStore.getState().clearTemplates();
  useMetadataStore.getState().clearMetadata();
  if (Capacitor.getPlatform() === "android") {
    try { await KiyoAutofill.clearAllAccounts(); } catch { /* ignore */ }
    try { await SecureKey.deleteKey(); } catch { /* ignore */ }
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
    // PIN을 아는 지금, 자동백업 키가 없으면 백그라운드로 만들고 바로 백업한다(잠금 해제를 막지 않음).
    ensureBackupKeyAndBackup(fileName, pin);
    return decrypted;
  } else {
    await setupVaultSession({ fileName });
    await loadVaultToStores(fileData);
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
    return baseData;
  }
};

export const backupDataFile = async (
  fileName: string,
  pin?: string
): Promise<KiyoVaultData> => {
  const session = useSessionStore.getState();
  if (!session.activeFileName) throw new Error("활성 데이터 파일이 없습니다.");
  const data = buildSnapshotFromStores(fileName);
  if (pin) {
    const { encryptedVaultData } = await createEncryptedVault(data, pin);
    await exportBackupFile(fileName, encryptedVaultData);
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

  // 자동백업 세대 파일(foo.prev1.json)을 복원해도 볼트 이름은 foo.json 기준으로 정한다.
  const normalizedFileName = normalizeDataFileName(stripBackupGenerationSuffix(fileName));
  const resolvedFileName = await fileTable.resolveFileName(normalizedFileName);

  // 자동백업 파일(v2): PIN + 자동백업 비밀번호로 연다.
  // 기기 안에는 PIN만으로 여는 일반 볼트로 다시 암호화해 저장한다.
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

/**
 * 볼트를 삭제한다. 이 볼트의 자동백업 키도 지운다(미결 이슈 1).
 * 자동백업 폴더의 백업 파일은 남긴다(삭제 후에도 복원할 수 있게).
 */
export const deleteVault = async (fileName: string): Promise<void> => {
  await fileTable.deleteFileRecord(fileName);
  try {
    await removeBackupKey(fileName);
  } catch (error) {
    console.warn(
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
  // 자동백업 키는 PIN이 섞여 있으므로 새 PIN으로 다시 만든다.
  try {
    await rotateBackupKeyForNewPin(fileName, newPin);
  } catch (error) {
    console.warn(
      "[autoBackup] backup key rotation failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  await saveStoresToFile();
};

/**
 * 현재 열린 볼트의 이름(fileName)을 바꾼다. PIN은 묻지 않는다(이미 잠금 해제 상태).
 *
 * 순서: db 행 이동 → 세션 이름 갱신 → 자동백업 키 이동 → 다시 저장.
 * db 행 이동이 성공하면 데이터는 새 이름 행에 온전히 있으므로, 뒤 단계가 실패해도 데이터는 잃지 않는다.
 * 다시 저장하면 볼트 안의 fileName이 새 이름이 되고, 자동백업이 켜져 있으면 새 이름으로 백업 파일이 생긴다.
 * 자동백업 폴더의 옛 이름 파일은 그대로 둔다.
 *
 * @returns 정규화된 새 파일 이름 (예: "new-name.json")
 */
export const renameVault = async (newName: string): Promise<string> => {
  const oldFileName = useSessionStore.getState().activeFileName;
  if (!oldFileName) {
    throw new Error("활성 데이터 파일이 없습니다.");
  }
  const newFileName = normalizeDataFileName(newName);
  if (newFileName === oldFileName) return oldFileName;

  await fileTable.renameFileRecord(oldFileName, newFileName);
  await setupVaultSession({ fileName: newFileName });
  try {
    await moveBackupKey(oldFileName, newFileName);
  } catch (error) {
    console.warn(
      "[autoBackup] backup key move failed:",
      error instanceof Error ? error.message : String(error)
    );
  }
  await saveStoresToFile();
  return newFileName;
};

/**
 * Store의 모든 CRUD 변경 후 자동 저장을 수행하는 핸들러.
 * 각 스토어의 현재 상태를 스냅샷으로 구성해 saveVault로 저장한다.
 */
async function handleSave(): Promise<void> {
  const session = useSessionStore.getState();
  if (!session.activeFileName) return; // no-op

  const snapshot = buildSnapshotFromStores(session.activeFileName);
  await saveVault(session.activeFileName, snapshot);
}

// 모듈 로드 시 저장 핸들러를 persistencePort에 등록한다.
// Store는 persistencePort.requestSave()로만 저장 요청을 보낼 수 있다.
registerSaveHandler(handleSave);
