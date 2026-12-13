import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Dexie from "dexie";

const secrets = new Map<string, string>();
vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    set: vi.fn(async ({ name, value }: { name: string; value: string }) => {
      secrets.set(name, value);
    }),
    get: vi.fn(async ({ name }: { name: string }) => ({ value: secrets.get(name) ?? null })),
    remove: vi.fn(async ({ name }: { name: string }) => {
      secrets.delete(name);
    }),
    removeByPrefix: vi.fn(async ({ prefix }: { prefix: string }) => {
      for (const k of [...secrets.keys()]) if (k.startsWith(prefix)) secrets.delete(k);
    }),
  },
}));

vi.mock("@capacitor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@capacitor/core")>();
  return {
    ...actual,
    Capacitor: { ...actual.Capacitor, isNativePlatform: () => true, getPlatform: () => "web" },
  };
});

const writeBackupToUri = vi.fn();
const checkBackupFolder = vi.fn();
const releaseBackupFolder = vi.fn();
vi.mock("@/files/externalFile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/files/externalFile")>();
  return {
    ...actual,
    writeBackupToUri: (...args: unknown[]) => writeBackupToUri(...args),
    checkBackupFolder: (...args: unknown[]) => checkBackupFolder(...args),
    releaseBackupFolder: (...args: unknown[]) => releaseBackupFolder(...args),
  };
});

vi.mock("@/crypto/backupEncryption", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/crypto/backupEncryption")>();
  return {
    ...actual,
    deriveBackupKeyBytes: (pin: string, password: string, salt: Uint8Array) =>
      actual.deriveBackupKeyBytes(pin, password, salt, 1),
    decryptBackupData: async (
      file: import("@/crypto/backupEncryption").EncryptedKiyoBackupData,
      pin: string,
      password: string,
    ) => actual.decryptBackupData({ ...file, kdf: { ...file.kdf, iterations: 1 } }, pin, password),
  };
});

import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { useSessionStore } from "@/store/sessionStore";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { useMetadataStore } from "@/store/metadataStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import {
  closeDataFile,
  createDataFile,
  deleteVault,
  lockVault,
  openImportedDataFile,
  saveStoresToFile,
  unlockVault,
} from "@/persistence/vaultPersistence";
import {
  clearBackupKeyCache,
  getBackupPassword,
  hasBackupKey,
  setBackupPassword,
} from "@/persistence/backupSecrets";
import { verifyAutoBackupFolder, stripBackupGenerationSuffix } from "@/persistence/autoBackup";
import {
  decryptBackupData,
  type EncryptedKiyoBackupData,
} from "@/crypto/backupEncryption";
import { createTestAccounts } from "@/test/fixtures/accountFixtures";

const URI = "content://tree/backup";
const PASSWORD = "backup-pw";

function lastWrite(): { data: EncryptedKiyoBackupData; fileName: string; rotate: boolean } {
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

describe("자동백업 흐름", () => {
  beforeEach(async () => {
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
    await db.open();
    await db.files.clear();
    secrets.clear();
    clearBackupKeyCache();
    writeBackupToUri.mockReset().mockResolvedValue({ success: true });
    checkBackupFolder.mockReset().mockResolvedValue("ok");
    releaseBackupFolder.mockReset().mockResolvedValue(undefined);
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

  it("저장하면 백업 파일을 쓰고, 잠금 해제 후 첫 백업 때만 세대를 민다 (이슈 7)", async () => {
    await createDataFile("v.json", "1111");
    await enableAutoBackupFor("v.json", "1111");

    await saveStoresToFile();
    expect(lastWrite()).toMatchObject({ fileName: "v.json", rotate: true });
    await saveStoresToFile();
    expect(lastWrite().rotate).toBe(false);
    expect(useAutoBackupStatusStore.getState().status).toBe("ok");

    await lockVault();
    await unlockVault("v.json", "1111");
    writeBackupToUri.mockClear();
    await saveStoresToFile();
    expect(lastWrite().rotate).toBe(true);
  });

  it("백업 파일에 비밀번호를 정한 시각이 들어가고 PIN + 비밀번호로 열린다 (이슈 10)", async () => {
    await createDataFile("v.json", "1111");
    useAccountStore.setState({ accounts: createTestAccounts(2) });
    await enableAutoBackupFor("v.json", "1111");

    await saveStoresToFile();
    const { data } = lastWrite();
    expect(typeof data.passwordSetAt).toBe("number");
    const restored = await decryptBackupData(data, "1111", PASSWORD);
    expect(restored.accounts).toHaveLength(2);
  });

  it("폴더 권한이 사라지면 해제와 같게 처리하고 안내를 남긴다 (이슈 3)", async () => {
    await createDataFile("v.json", "1111");
    await enableAutoBackupFor("v.json", "1111");
    writeBackupToUri.mockResolvedValue({ success: false, errorCode: "PERMISSION_REVOKED" });

    await saveStoresToFile();

    const settings = useSettingsStore.getState();
    expect(settings.autoBackupEnabled).toBe(false);
    expect(settings.autoBackupUri).toBeNull();
    expect(settings.autoBackupNotice).toBe("permissionRevoked");
    expect(await getBackupPassword()).toBeNull();
    expect(secrets.size).toBe(0);
    expect(releaseBackupFolder).toHaveBeenCalledWith(URI);
  });

  it("그 밖의 쓰기 실패는 켜 둔 채 실패 상태만 남긴다 (이슈 3)", async () => {
    await createDataFile("v.json", "1111");
    await enableAutoBackupFor("v.json", "1111");
    writeBackupToUri.mockResolvedValue({ success: false, errorCode: "WRITE_FAILED", errorMessage: "disk" });

    await saveStoresToFile();

    expect(useSettingsStore.getState().autoBackupEnabled).toBe(true);
    expect(useAutoBackupStatusStore.getState()).toMatchObject({ status: "failed", error: "disk" });

    writeBackupToUri.mockResolvedValue({ success: true });
    await saveStoresToFile();
    expect(lastWrite().rotate).toBe(true);
    expect(useAutoBackupStatusStore.getState().status).toBe("ok");
  });

  it("백업 폴더 공간이 부족하면 켜 둔 채 공간 부족 상태를 따로 남긴다", async () => {
    await createDataFile("v.json", "1111");
    await enableAutoBackupFor("v.json", "1111");
    writeBackupToUri.mockResolvedValue({ success: false, errorCode: "NO_SPACE", errorMessage: "ENOSPC" });

    await saveStoresToFile();

    expect(useSettingsStore.getState().autoBackupEnabled).toBe(true);
    expect(useAutoBackupStatusStore.getState().status).toBe("noSpace");
  });

  it("켜져 있는데 비밀번호가 사라졌으면 쓰지 않고 다시 설정하라고 표시한다 (이슈 8)", async () => {
    await createDataFile("v.json", "1111");
    useSettingsStore.setState({ autoBackupEnabled: true, autoBackupUri: URI });

    await saveStoresToFile();

    expect(writeBackupToUri).not.toHaveBeenCalled();
    expect(useAutoBackupStatusStore.getState().status).toBe("passwordMissing");
  });

  it("다른 볼트를 PIN으로 처음 열면 키를 만들고 바로 백업한다 (이슈 2)", async () => {
    await createDataFile("a.json", "1111");
    await createDataFile("b.json", "2222");
    await enableAutoBackupFor("b.json", "2222");
    await lockVault();
    await closeDataFile();
    writeBackupToUri.mockClear();

    await unlockVault("a.json", "1111");

    await vi.waitFor(() => expect(writeBackupToUri).toHaveBeenCalled());
    expect(lastWrite().fileName).toBe("a.json");
    expect(await hasBackupKey("a.json")).toBe(true);
    await decryptBackupData(lastWrite().data, "1111", PASSWORD);
  });

  it("볼트를 지우면 키도 지운다 (이슈 1)", async () => {
    await createDataFile("v.json", "1111");
    await enableAutoBackupFor("v.json", "1111");
    await closeDataFile();

    await deleteVault("v.json");

    expect(await fileTable.getFileRecord("v.json")).toBeNull();
    clearBackupKeyCache();
    expect(await hasBackupKey("v.json")).toBe(false);
  });

  it("같은 이름으로 새 볼트를 만들면 남아 있던 옛 키를 버리고 새 PIN으로 만든다 (이슈 1, 4)", async () => {
    await createDataFile("keep.json", "0000");
    await createDataFile("v.json", "1111");
    await enableAutoBackupFor("v.json", "1111");
    await closeDataFile();
    await fileTable.deleteFileRecord("v.json");
    expect(await hasBackupKey("v.json")).toBe(true);
    writeBackupToUri.mockClear();

    await createDataFile("v.json", "9999");

    await vi.waitFor(() => expect(writeBackupToUri).toHaveBeenCalled());
    const { data, fileName } = lastWrite();
    expect(fileName).toBe("v.json");
    await expect(decryptBackupData(data, "9999", PASSWORD)).resolves.toBeTruthy();
    await expect(decryptBackupData(data, "1111", PASSWORD)).rejects.toBeTruthy();
  });

  it("세대 파일을 복원하면 세대 표시를 뗀 이름으로 볼트를 만든다 (이슈 7)", async () => {
    const data = {
      version: 1 as const,
      fileName: "foo.json",
      updatedAt: Date.now(),
      accounts: [],
      templates: [],
      metadata: [],
    };
    const restored = await openImportedDataFile(JSON.stringify(data), "", "foo.prev1.json");
    expect(restored.fileName).toBe("foo.json");
    expect(stripBackupGenerationSuffix("foo.prev2.json")).toBe("foo.json");
    expect(stripBackupGenerationSuffix("foo.json")).toBe("foo.json");
  });

  describe("폴더 권한 확인 (이슈 5)", () => {
    it("영구 권한이 없으면 끄고 안내를 남긴다", async () => {
      await createDataFile("v.json", "1111");
      await enableAutoBackupFor("v.json", "1111");
      checkBackupFolder.mockResolvedValue("noPermission");

      expect(await verifyAutoBackupFolder()).toBe("noPermission");
      expect(useSettingsStore.getState()).toMatchObject({
        autoBackupEnabled: false,
        autoBackupUri: null,
        autoBackupNotice: "permissionRevoked",
      });
    });

    it("폴더만 확인하지 못하면 끄지 않고 경고만 한다", async () => {
      await createDataFile("v.json", "1111");
      await enableAutoBackupFor("v.json", "1111");
      checkBackupFolder.mockResolvedValue("folderUnavailable");

      expect(await verifyAutoBackupFolder()).toBe("folderUnavailable");
      expect(useSettingsStore.getState().autoBackupEnabled).toBe(true);
      expect(await getBackupPassword()).toBe(PASSWORD);
      expect(useAutoBackupStatusStore.getState().status).toBe("folderUnavailable");
    });
  });
});
