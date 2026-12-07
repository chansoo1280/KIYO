import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Dexie from "dexie";

const secrets = new Map<string, string>();
const secretGet = vi.fn(async ({ name }: { name: string }) => ({ value: secrets.get(name) ?? null }));
vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    set: vi.fn(async ({ name, value }: { name: string; value: string }) => {
      secrets.set(name, value);
    }),
    get: (options: { name: string }) => secretGet(options),
    remove: vi.fn(async ({ name }: { name: string }) => {
      secrets.delete(name);
    }),
    removeByPrefix: vi.fn(async ({ prefix }: { prefix: string }) => {
      for (const k of [...secrets.keys()]) if (k.startsWith(prefix)) secrets.delete(k);
    }),
  },
}));

let platform = "web";
vi.mock("@capacitor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@capacitor/core")>();
  return {
    ...actual,
    Capacitor: { ...actual.Capacitor, isNativePlatform: () => true, getPlatform: () => platform },
  };
});

const clearAllAccounts = vi.fn();
vi.mock("@/plugins/kiyoautofill", () => ({
  KiyoAutofill: { clearAllAccounts: () => clearAllAccounts() },
}));

const deleteKey = vi.fn();
vi.mock("@/plugins/kiyosecurekey", () => ({
  KiyoSecureKey: { deleteKey: () => deleteKey() },
}));

const clipboardClear = vi.fn();
vi.mock("@/plugins/kiyoclipboard", () => ({
  KiyoClipboard: { clear: () => clipboardClear() },
}));

const writeBackupToUri = vi.fn();
const exportBackupFile = vi.fn().mockResolvedValue({ success: true });
vi.mock("@/files/externalFile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/files/externalFile")>();
  return {
    ...actual,
    writeBackupToUri: (...args: unknown[]) => writeBackupToUri(...args),
    exportBackupFile: (...args: unknown[]) => exportBackupFile(...args),
  };
});

let deriveGate: Promise<void> | null = null;
vi.mock("@/crypto/backupEncryption", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/crypto/backupEncryption")>();
  return {
    ...actual,
    deriveBackupKeyBytes: async (pin: string, password: string, salt: Uint8Array) => {
      if (deriveGate) await deriveGate;
      return actual.deriveBackupKeyBytes(pin, password, salt, 1);
    },
    decryptBackupData: async (
      file: import("@/crypto/backupEncryption").EncryptedKiyoBackupData,
      pin: string,
      password: string,
    ) => actual.decryptBackupData({ ...file, kdf: { ...file.kdf, iterations: 1 } }, pin, password),
  };
});

import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { FileStorageErrorCode } from "@/database/fileStorage.error";
import { useSessionStore } from "@/store/sessionStore";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { useMetadataStore } from "@/store/metadataStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import {
  backupDataFile,
  changePin,
  closeDataFile,
  createDataFile,
  lockVault,
  openImportedDataFile,
  saveStoresToFile,
  unlockVault,
} from "@/persistence/vaultPersistence";
import {
  clearBackupKeyCache,
  getBackupKey,
  hasBackupKey,
  setBackupPassword,
} from "@/persistence/backupSecrets";
import {
  BACKUP_KDF_ITERATIONS,
  decryptBackupData,
  deriveBackupKeyBytes,
  encryptBackupData,
  type EncryptedKiyoBackupData,
} from "@/crypto/backupEncryption";
import { createCryptoKey, encryptData } from "@/crypto/encryption";
import { toBase64 } from "@/crypto/crypto.utils";
import { createTestAccounts } from "@/test/fixtures/accountFixtures";
import type { KiyoVaultData } from "@/models/vault";

const URI = "content://tree/backup";
const PASSWORD = "backup-pw";

const vault = (fileName: string, accountCount = 0): KiyoVaultData => ({
  version: 1,
  fileName,
  updatedAt: Date.now(),
  accounts: createTestAccounts(accountCount),
  templates: [],
  metadata: [],
});

function lastBackup(): { data: EncryptedKiyoBackupData; fileName: string; rotate: boolean } {
  const call = writeBackupToUri.mock.calls.at(-1)!;
  return {
    data: call[1] as EncryptedKiyoBackupData,
    fileName: call[2] as string,
    rotate: (call[3] as { rotate?: boolean } | undefined)?.rotate ?? false,
  };
}

async function enableAutoBackupFor(fileName: string, pin: string) {
  useSettingsStore.setState({ autoBackupEnabled: true, autoBackupUri: URI, autoBackupNotice: null });
  await setBackupPassword(fileName, pin, PASSWORD);
}

async function backupFileFor(data: unknown, pin: string, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyBytes = await deriveBackupKeyBytes(pin, password, salt);
  return encryptBackupData(data as KiyoVaultData, keyBytes, salt, BACKUP_KDF_ITERATIONS);
}

async function v1FileFor(data: unknown, pin: string) {
  const { key, salt } = await createCryptoKey(pin);
  return encryptData(data as KiyoVaultData, key, salt);
}

describe("볼트 보안 흐름", () => {
  beforeEach(async () => {
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
    await db.open();
    await db.files.clear();
    secrets.clear();
    clearBackupKeyCache();
    secretGet.mockClear();
    platform = "web";
    deriveGate = null;
    clearAllAccounts.mockReset().mockResolvedValue(undefined);
    deleteKey.mockReset().mockResolvedValue(undefined);
    clipboardClear.mockReset().mockResolvedValue(undefined);
    writeBackupToUri.mockReset().mockResolvedValue({ success: true });
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useAccountStore.setState({ accounts: [] });
    useTemplateStore.setState({ templates: [] });
    useMetadataStore.setState({ metadata: [] });
    useSettingsStore.setState({ autoBackupEnabled: false, autoBackupUri: null, autoBackupNotice: null });
    useAutoBackupStatusStore.setState({ status: "idle", error: null });
    await lockVault();
  });

  afterEach(async () => {
    await db.files.clear();
  });

  describe("openImportedDataFile 자동백업 파일(v2)", () => {
    it("비밀번호가 없으면 BACKUP_PASSWORD_REQUIRED", async () => {
      const file = await backupFileFor(vault("b.json"), "1111", PASSWORD);
      await expect(openImportedDataFile(JSON.stringify(file), "1111", "b.json")).rejects.toMatchObject({
        code: FileStorageErrorCode.BACKUP_PASSWORD_REQUIRED,
      });
      expect(await fileTable.getAllFileNames()).toEqual([]);
    });

    it("PIN이나 비밀번호가 틀리면 BACKUP_CREDENTIALS_MISMATCH", async () => {
      const file = JSON.stringify(await backupFileFor(vault("b.json"), "1111", PASSWORD));
      await expect(openImportedDataFile(file, "2222", "b.json", PASSWORD)).rejects.toMatchObject({
        code: FileStorageErrorCode.BACKUP_CREDENTIALS_MISMATCH,
      });
      await expect(openImportedDataFile(file, "1111", "b.json", "other")).rejects.toMatchObject({
        code: FileStorageErrorCode.BACKUP_CREDENTIALS_MISMATCH,
      });
      expect(await fileTable.getAllFileNames()).toEqual([]);
    });

    it("풀었는데 Kiyo 파일이 아니면 INVALID_FILE_FORMAT", async () => {
      const file = await backupFileFor({ hello: "world" }, "1111", PASSWORD);
      await expect(
        openImportedDataFile(JSON.stringify(file), "1111", "b.json", PASSWORD),
      ).rejects.toMatchObject({ code: FileStorageErrorCode.INVALID_FILE_FORMAT });
    });

    it("맞으면 계정을 불러오고 PIN으로 암호화해 저장한다", async () => {
      const file = await backupFileFor(vault("b.json", 2), "1111", PASSWORD);

      const restored = await openImportedDataFile(JSON.stringify(file), "1111", "b.json", PASSWORD);

      expect(restored.fileName).toBe("b.json");
      expect(useAccountStore.getState().accounts).toHaveLength(2);
      expect(useSessionStore.getState()).toMatchObject({ activeFileName: "b.json" });
      expect(useSessionStore.getState().cryptoKey).not.toBeNull();
      expect((await fileTable.getFileInfo("b.json")).encrypted).toBe(true);

      await lockVault();
      await closeDataFile();
      const reopened = await unlockVault("b.json", "1111");
      expect(reopened?.accounts).toHaveLength(2);
    });
  });

  describe("내보내기 비밀번호 파일(v3)", () => {
    const EXPORT_PASSWORD = "export-pass-12";

    async function exportedFile(accountCount: number) {
      const { key: cryptoKey, salt } = await createCryptoKey("1111");
      await fileTable.upsertFileRecord("src.json", await encryptData(vault("src.json", accountCount), cryptoKey, salt));
      useSessionStore.setState({ activeFileName: "src.json", cryptoKey, salt });
      useAccountStore.setState({ accounts: createTestAccounts(accountCount) });
      exportBackupFile.mockClear();
      await backupDataFile("src-backup.json", EXPORT_PASSWORD);
      return JSON.stringify(exportBackupFile.mock.calls.at(-1)![1]);
    }

    it("암호화 내보내기는 v3 형식(60만 회)으로 쓰고, 짧은 비밀번호는 거부한다", async () => {
      const file = JSON.parse(await exportedFile(1));
      expect(file).toMatchObject({
        version: 3,
        protection: "export-password",
        kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600_000 },
      });
      await expect(backupDataFile("x.json", "short")).rejects.toMatchObject({
        code: FileStorageErrorCode.INVALID_PIN,
      });
    });

    it("가져오면 내보내기 비밀번호가 볼트 PIN이 되고, PIN 변경으로 짧은 PIN으로 바꿀 수 있다", async () => {
      const file = await exportedFile(2);
      await closeDataFile();

      const restored = await openImportedDataFile(file, EXPORT_PASSWORD, "src-backup.json");
      expect(useAccountStore.getState().accounts).toHaveLength(2);
      const name = restored.fileName;

      await lockVault();
      await closeDataFile();
      expect((await unlockVault(name, EXPORT_PASSWORD))?.accounts).toHaveLength(2);

      await changePin(name, "4321");
      await lockVault();
      await closeDataFile();
      expect((await unlockVault(name, "4321"))?.accounts).toHaveLength(2);
    });

    it("틀린 비밀번호는 EXPORT_CREDENTIALS_MISMATCH이고 볼트를 추가하지 않는다", async () => {
      const file = await exportedFile(1);
      await closeDataFile();
      await db.files.clear();
      await expect(openImportedDataFile(file, "wrong-password", "src-backup.json")).rejects.toMatchObject({
        code: FileStorageErrorCode.EXPORT_CREDENTIALS_MISMATCH,
      });
      expect(await fileTable.getAllFileNames()).toEqual([]);
    });

    it("반복 횟수가 범위를 벗어난 파일은 v3로 인식하지 않는다", async () => {
      const file = JSON.parse(await exportedFile(1));
      await closeDataFile();
      await db.files.clear();
      const tampered = JSON.stringify({ ...file, kdf: { ...file.kdf, iterations: 1e9 } });
      await expect(openImportedDataFile(tampered, EXPORT_PASSWORD, "src-backup.json")).rejects.toMatchObject({
        code: FileStorageErrorCode.INVALID_FILE_FORMAT,
      });
      expect(await fileTable.getAllFileNames()).toEqual([]);
    });
  });

  describe("openImportedDataFile 볼트 파일", () => {
    it("JSON이 아니면 INVALID_FILE_FORMAT", async () => {
      await expect(openImportedDataFile("{not json", "1111", "a.json")).rejects.toMatchObject({
        code: FileStorageErrorCode.INVALID_FILE_FORMAT,
      });
    });

    it("파일 이름이 없으면 INVALID_FILE_FORMAT", async () => {
      await expect(openImportedDataFile(JSON.stringify(vault("a.json")), "", "")).rejects.toMatchObject({
        code: FileStorageErrorCode.INVALID_FILE_FORMAT,
      });
    });

    it("평문인데 Kiyo 파일이 아니면 INVALID_FILE_FORMAT", async () => {
      await expect(
        openImportedDataFile(JSON.stringify({ version: 1, accounts: [] }), "", "a.json"),
      ).rejects.toMatchObject({ code: FileStorageErrorCode.INVALID_FILE_FORMAT });
      expect(await fileTable.getAllFileNames()).toEqual([]);
    });

    it("암호화 파일의 salt가 비었거나 16바이트가 아니면 INVALID_SALT", async () => {
      const file = await v1FileFor(vault("a.json"), "1111");
      await expect(
        openImportedDataFile(JSON.stringify({ ...file, salt: "" }), "1111", "a.json"),
      ).rejects.toMatchObject({ code: FileStorageErrorCode.INVALID_SALT });
      await expect(
        openImportedDataFile(JSON.stringify({ ...file, salt: toBase64(new Uint8Array(8)) }), "1111", "a.json"),
      ).rejects.toMatchObject({ code: FileStorageErrorCode.INVALID_SALT });
      expect(await fileTable.getAllFileNames()).toEqual([]);
    });

    it("암호화 파일을 틀린 PIN으로 열면 실패하고 저장하지 않는다", async () => {
      const file = await v1FileFor(vault("a.json"), "1111");
      await expect(openImportedDataFile(JSON.stringify(file), "2222", "a.json")).rejects.toBeTruthy();
      expect(await fileTable.getAllFileNames()).toEqual([]);
      expect(useSessionStore.getState().cryptoKey).toBeNull();
    });

    it("암호화 파일을 풀었는데 Kiyo 파일이 아니면 INVALID_FILE_FORMAT", async () => {
      const file = await v1FileFor({ hello: "world" }, "1111");
      await expect(openImportedDataFile(JSON.stringify(file), "1111", "a.json")).rejects.toMatchObject({
        code: FileStorageErrorCode.INVALID_FILE_FORMAT,
      });
    });

    it("암호화 파일을 맞는 PIN으로 열면 계정을 불러오고 같은 PIN으로 다시 열린다", async () => {
      const file = await v1FileFor(vault("a.json", 3), "1111");

      const restored = await openImportedDataFile(JSON.stringify(file), "1111", "a.json");

      expect(restored.fileName).toBe("a.json");
      expect(useAccountStore.getState().accounts).toHaveLength(3);
      expect(useSessionStore.getState().activeFileName).toBe("a.json");
      expect(useSessionStore.getState().cryptoKey).not.toBeNull();
      await lockVault();
      await closeDataFile();
      expect((await unlockVault("a.json", "1111"))?.accounts).toHaveLength(3);
    });
  });

  describe("lockVault", () => {
    it("잠그면 복호화된 계정·템플릿을 메모리에서 비우고, 다시 열면 그대로 돌아온다", async () => {
      await openImportedDataFile(JSON.stringify(await v1FileFor(vault("l.json", 2), "1111")), "1111", "l.json");
      expect(useAccountStore.getState().accounts).toHaveLength(2);
      const templateCount = useTemplateStore.getState().templates.length;

      await lockVault();
      expect(useAccountStore.getState().accounts).toEqual([]);
      expect(useTemplateStore.getState().templates).toEqual([]);
      expect(useMetadataStore.getState().metadata).toEqual([]);
      expect(useSessionStore.getState().initialized).toBe(false);
      expect((await fileTable.getFileInfo("l.json")).encrypted).toBe(true);

      const reopened = await unlockVault("l.json", "1111");
      expect(reopened?.accounts).toHaveLength(2);
      expect(useAccountStore.getState().accounts).toHaveLength(2);
      expect(useTemplateStore.getState().templates).toHaveLength(templateCount);
    });

    it("잠긴 동안 저장이 호출돼도 파일을 덮어쓰지 않는다", async () => {
      await openImportedDataFile(JSON.stringify(await v1FileFor(vault("l.json", 2), "1111")), "1111", "l.json");
      await lockVault();
      const before = (await fileTable.getFileInfo("l.json")).fileData;

      await saveStoresToFile();

      const after = await fileTable.getFileInfo("l.json");
      expect(after.encrypted).toBe(true);
      expect(after.fileData).toEqual(before);
      expect((await unlockVault("l.json", "1111"))?.accounts).toHaveLength(2);
    });
  });

  describe("changePin", () => {
    it("파일 이름이 없으면 예외", async () => {
      await expect(changePin("", "2222")).rejects.toThrow();
    });

    it("바꾼 뒤에는 새 PIN으로만 열린다", async () => {
      await createDataFile("v.json", "1111");
      useAccountStore.setState({ accounts: createTestAccounts(2) });

      await changePin("v.json", "2222");
      await lockVault();
      await closeDataFile();

      await expect(unlockVault("v.json", "1111")).rejects.toBeTruthy();
      expect((await unlockVault("v.json", "2222"))?.accounts).toHaveLength(2);
    });

    it("자동백업 키도 새 PIN으로 바꿔 다음 백업은 새 PIN으로만 열린다", async () => {
      await createDataFile("v.json", "1111");
      await enableAutoBackupFor("v.json", "1111");

      await changePin("v.json", "2222");

      const { data, fileName } = lastBackup();
      expect(fileName).toBe("v.json");
      await expect(decryptBackupData(data, "2222", PASSWORD)).resolves.toBeTruthy();
      await expect(decryptBackupData(data, "1111", PASSWORD)).rejects.toBeTruthy();
    });

    it("자동백업 키를 바꾸지 못해도 PIN 변경은 끝난다", async () => {
      await createDataFile("v.json", "1111");
      await enableAutoBackupFor("v.json", "1111");
      secretGet.mockRejectedValueOnce(new Error("keystore"));

      await changePin("v.json", "2222");
      await lockVault();
      await closeDataFile();

      await expect(unlockVault("v.json", "2222")).resolves.toBeTruthy();
    });
  });

  describe("잠금과 닫기", () => {
    it("잠그면 메모리 속 자동백업 키를 버린다", async () => {
      await createDataFile("v.json", "1111");
      await enableAutoBackupFor("v.json", "1111");
      expect(await getBackupKey("v.json")).not.toBeNull();
      secrets.delete("autoBackup.key.v.json");

      await lockVault();

      expect(await getBackupKey("v.json")).toBeNull();
    });

    it("닫으면 메모리 속 자동백업 키를 버리고 다음 백업에서 세대를 다시 민다", async () => {
      await createDataFile("v.json", "1111");
      await enableAutoBackupFor("v.json", "1111");
      await saveStoresToFile();
      await saveStoresToFile();
      expect(lastBackup().rotate).toBe(false);
      secrets.delete("autoBackup.key.v.json");

      await closeDataFile();

      expect(await getBackupKey("v.json")).toBeNull();
      await enableAutoBackupFor("v.json", "1111");
      await unlockVault("v.json", "1111");
      writeBackupToUri.mockClear();
      await saveStoresToFile();
      expect(lastBackup().rotate).toBe(true);
    });

    it("Android에서 닫으면 자동완성 계정과 생체인증 키를 지운다", async () => {
      platform = "android";
      await createDataFile("v.json", "1111");

      await closeDataFile();

      expect(clearAllAccounts).toHaveBeenCalledTimes(1);
      expect(deleteKey).toHaveBeenCalledTimes(1);
    });

    it("Android 정리가 실패해도 닫기는 끝난다", async () => {
      platform = "android";
      await createDataFile("v.json", "1111");
      clearAllAccounts.mockRejectedValue(new Error("x"));
      deleteKey.mockRejectedValue(new Error("x"));

      await closeDataFile();

      expect(useSessionStore.getState().activeFileName).toBeNull();
    });

    it("닫으면 클립보드를 지운다", async () => {
      await createDataFile("v.json", "1111");
      clipboardClear.mockClear();

      await closeDataFile();

      expect(clipboardClear).toHaveBeenCalledTimes(1);
    });

    it("클립보드를 지우지 못해도 닫기는 끝난다", async () => {
      await createDataFile("v.json", "1111");
      clipboardClear.mockRejectedValue(new Error("x"));

      await closeDataFile();

      expect(useSessionStore.getState().activeFileName).toBeNull();
    });

    it("자동백업 키가 아직 없어 백업을 건너뛰면 이전 성공 상태를 지운다", async () => {
      await createDataFile("v.json", "1111");
      await enableAutoBackupFor("v.json", "1111");
      await saveStoresToFile();
      expect(useAutoBackupStatusStore.getState().status).toBe("ok");
      secrets.delete("autoBackup.key.v.json");
      clearBackupKeyCache();
      writeBackupToUri.mockClear();

      await saveStoresToFile();

      expect(writeBackupToUri).not.toHaveBeenCalled();
      expect(useAutoBackupStatusStore.getState().status).toBe("idle");
    });

    it("웹에서 닫으면 Android 정리를 부르지 않는다", async () => {
      await createDataFile("v.json", "1111");

      await closeDataFile();

      expect(clearAllAccounts).not.toHaveBeenCalled();
      expect(deleteKey).not.toHaveBeenCalled();
    });
  });

  describe("잠금 해제 후 키를 만든 뒤의 백업", () => {
    async function unlockWithPendingKey() {
      await createDataFile("a.json", "1111");
      await createDataFile("b.json", "2222");
      await enableAutoBackupFor("b.json", "2222");
      await lockVault();
      await closeDataFile();
      writeBackupToUri.mockClear();

      let release!: () => void;
      deriveGate = new Promise((resolve) => {
        release = resolve;
      });
      await unlockVault("a.json", "1111");
      return () => {
        deriveGate = null;
        release();
      };
    }

    async function settle() {
      await vi.waitFor(() => expect(secrets.has("autoBackup.key.a.json")).toBe(true));
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    it("그 사이 잠그면 저장하지 않고 볼트는 암호화된 채로 둔다", async () => {
      const release = await unlockWithPendingKey();

      await lockVault();
      release();
      await settle();

      expect(writeBackupToUri).not.toHaveBeenCalled();
      expect((await fileTable.getFileInfo("a.json")).encrypted).toBe(true);
    });

    it("그 사이 다른 볼트로 바뀌면 옛 볼트 이름으로 저장하지 않는다", async () => {
      const release = await unlockWithPendingKey();

      useSessionStore.setState({ activeFileName: "b.json" });
      release();
      await settle();

      expect(writeBackupToUri).not.toHaveBeenCalled();
    });

    it("그대로면 바로 백업한다", async () => {
      const release = await unlockWithPendingKey();

      release();

      await vi.waitFor(() => expect(writeBackupToUri).toHaveBeenCalled());
      expect(lastBackup().fileName).toBe("a.json");
      expect(await hasBackupKey("a.json")).toBe(true);
    });
  });
});
