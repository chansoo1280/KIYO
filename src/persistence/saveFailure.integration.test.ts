import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Dexie from "dexie";
import { db } from "@/database/db";
import { FileStorageErrorCode, isQuotaExceededError } from "@/database/fileStorage.error";
import { useSessionStore } from "@/store/sessionStore";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { useMetadataStore } from "@/store/metadataStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import {
  closeDataFile,
  createDataFile,
  lockVault,
  saveStoresToFile,
  unlockVault,
} from "@/persistence/vaultPersistence";
import { createTestAccount } from "@/test/fixtures/accountFixtures";

const quotaError = () => new DOMException("The quota has been exceeded.", "QuotaExceededError");

const failWrites = () => vi.spyOn(db.files, "put").mockRejectedValue(quotaError());

const storedAccountTitles = async (fileName: string, pin: string) => {
  await lockVault();
  const data = await unlockVault(fileName, pin);
  return data?.accounts.map((a) => a.title) ?? [];
};

describe("볼트 저장 실패와 저장 공간 부족 (vault-persistence.md FR-6)", () => {
  beforeEach(async () => {
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
    await db.open();
    await db.files.clear();
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useAccountStore.setState({ accounts: [] });
    useTemplateStore.setState({ templates: [] });
    useMetadataStore.setState({ metadata: [] });
    useUnsavedChangesStore.getState().reset();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.files.clear();
  });

  it("Dexie가 감싼 QuotaExceededError도 공간 부족으로 알아본다", () => {
    expect(isQuotaExceededError(quotaError())).toBe(true);
    expect(isQuotaExceededError({ name: "AbortError", inner: quotaError() })).toBe(true);
    expect(isQuotaExceededError(new Error("other"))).toBe(false);
  });

  it("공간이 부족하면 STORAGE_QUOTA_EXCEEDED로 실패하고, 이전 볼트는 그대로 두고 변경은 메모리에 남긴다", async () => {
    await createDataFile("v.json", "1111");
    const before = await db.files.get("v.json");
    failWrites();

    await expect(
      useAccountStore.getState().addAccount(createTestAccount({ title: "새 계정" })),
    ).rejects.toMatchObject({ code: FileStorageErrorCode.STORAGE_QUOTA_EXCEEDED });

    expect(useAccountStore.getState().accounts.map((a) => a.title)).toContain("새 계정");
    expect(useUnsavedChangesStore.getState()).toMatchObject({
      saveFailed: true,
      saveError: "저장 공간이 부족합니다.",
    });
    expect(await db.files.get("v.json")).toEqual(before);
  });

  it("다시 저장에 성공하면 그 변경까지 저장하고 실패 상태를 지운다", async () => {
    await createDataFile("v.json", "1111");
    const put = failWrites();
    await useAccountStore.getState().addAccount(createTestAccount({ title: "새 계정" })).catch(() => undefined);

    put.mockRestore();
    await saveStoresToFile();

    expect(useUnsavedChangesStore.getState().saveFailed).toBe(false);
    expect(await storedAccountTitles("v.json", "1111")).toContain("새 계정");
  });

  it("자동 잠금 직전 저장이 성공하면 변경을 지키고 안내하지 않는다", async () => {
    await createDataFile("v.json", "1111");
    const put = failWrites();
    await useAccountStore.getState().addAccount(createTestAccount({ title: "새 계정" })).catch(() => undefined);
    put.mockRestore();

    await lockVault("auto");

    expect(useUnsavedChangesStore.getState()).toMatchObject({ saveFailed: false, lostOnLock: false });
    expect((await unlockVault("v.json", "1111"))?.accounts.map((a) => a.title)).toContain("새 계정");
  });

  it("자동 잠금 직전 저장도 실패하면 잠그고, 변경을 버렸다는 안내를 남긴다", async () => {
    await createDataFile("v.json", "1111");
    failWrites();
    await useAccountStore.getState().addAccount(createTestAccount({ title: "새 계정" })).catch(() => undefined);

    await lockVault("auto");

    expect(useSessionStore.getState().cryptoKey).toBeNull();
    expect(useUnsavedChangesStore.getState()).toMatchObject({ saveFailed: false, lostOnLock: true });
    vi.restoreAllMocks();
    expect((await unlockVault("v.json", "1111"))?.accounts.map((a) => a.title)).not.toContain("새 계정");
    expect(useUnsavedChangesStore.getState().lostOnLock).toBe(true);
  });

  it("볼트를 닫으면 저장 실패 상태와 안내를 지운다", async () => {
    await createDataFile("v.json", "1111");
    failWrites();
    await useAccountStore.getState().addAccount(createTestAccount({ title: "새 계정" })).catch(() => undefined);
    vi.restoreAllMocks();

    await closeDataFile();

    expect(useUnsavedChangesStore.getState()).toMatchObject({ saveFailed: false, lostOnLock: false });
  });
});
