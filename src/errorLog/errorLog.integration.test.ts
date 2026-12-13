import { describe, it, expect, beforeEach, vi } from "vitest";
import Dexie from "dexie";

const CANARY = "KIYO_CANARY_7c1e";
const PIN = "8642";
const FILE_NAME = `${CANARY}-vault.json`;

vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    set: vi.fn(async () => undefined),
    get: vi.fn(async () => ({ value: null })),
    remove: vi.fn(async () => undefined),
    removeByPrefix: vi.fn(async () => undefined),
  },
}));

vi.mock("@capacitor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@capacitor/core")>();
  return {
    ...actual,
    Capacitor: { ...actual.Capacitor, isNativePlatform: () => true, getPlatform: () => "android" },
  };
});

const syncAccountsFromReact = vi.fn();
vi.mock("@/plugins/kiyoautofill", () => ({
  KiyoAutofill: {
    clearAllAccounts: vi.fn(async () => undefined),
    isAutofillEnabled: vi.fn(async () => ({ enabled: true, isOurService: true })),
    syncAccountsFromReact: (...args: unknown[]) => syncAccountsFromReact(...args),
  },
}));

vi.mock("@/plugins/kiyosecurekey", () => ({
  KiyoSecureKey: { deleteKey: vi.fn(async () => undefined) },
}));

vi.mock("@/plugins/kiyoclipboard", () => ({
  KiyoClipboard: { clear: vi.fn(async () => undefined) },
}));

import { db } from "@/database/db";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { createDataFile, lockVault, openImportedDataFile, saveStoresToFile } from "@/persistence/vaultPersistence";
import { ERROR_LOG_STORAGE_KEY, formatReport, readErrorLog, recordError } from "@/errorLog/errorLog";
import type { Account } from "@/models/account";

function canaryAccount(): Account {
  return {
    id: 1,
    title: `${CANARY} bank`,
    url: `https://${CANARY.toLowerCase()}.example.com`,
    tags: [CANARY],
    fields: [
      { id: "u", label: `${CANARY} user`, type: "email", value: `${CANARY}@mail.com` },
      { id: "p", label: "password", type: "password", value: `${CANARY}-pw` },
    ],
    packageNames: [`com.${CANARY.toLowerCase()}.app`],
    createdAt: 1,
    updatedAt: 1,
  } as unknown as Account;
}

function assertNoUserData(): void {
  const stored = localStorage.getItem(ERROR_LOG_STORAGE_KEY) ?? "";
  const report = formatReport(readErrorLog(), {
    appVersion: "1.0.0",
    androidVersion: "14",
    model: "m",
    webViewVersion: "w",
  });
  for (const text of [stored, report]) {
    expect(text).not.toContain(CANARY);
    expect(text.toLowerCase()).not.toContain(CANARY.toLowerCase());
    expect(text).not.toContain(PIN);
    expect(text).not.toContain("vault.json");
  }
}

describe("오류 기록에는 사용자 데이터가 남지 않는다", () => {
  beforeEach(async () => {
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
    await db.open();
    await db.files.clear();
    localStorage.clear();
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useAccountStore.setState({ accounts: [], syncStatus: "idle", syncError: null });
    useSettingsStore.setState({ autoBackupEnabled: false, autoBackupUri: null, autofillEnabled: true });
    await lockVault();
  });

  it("볼트 저장이 공간 부족으로 실패해도", async () => {
    await createDataFile(FILE_NAME, PIN);
    useAccountStore.setState({ accounts: [canaryAccount()] });
    const put = vi.spyOn(db.files, "put").mockRejectedValue(
      new DOMException(`${CANARY} ${FILE_NAME}`, "QuotaExceededError"),
    );
    await expect(saveStoresToFile()).rejects.toBeDefined();
    put.mockRestore();

    const entries = readErrorLog();
    expect(entries.map((e) => e.operation)).toContain("vault-save");
    assertNoUserData();
  });

  it("손상된 파일을 가져오다 실패해도", async () => {
    const corrupted = JSON.stringify({ version: 1, fileName: FILE_NAME, accounts: CANARY });
    const error = await openImportedDataFile(corrupted, PIN, FILE_NAME).catch((e: unknown) => e);
    expect(error).toBeDefined();
    recordError(error, "vault-import");

    expect(readErrorLog()).toHaveLength(1);
    assertNoUserData();
  });

  it("자동완성 동기화가 실패해도", async () => {
    useAccountStore.setState({ accounts: [canaryAccount()] });
    syncAccountsFromReact.mockRejectedValue(
      Object.assign(new Error(`sync failed for ${CANARY}`), { code: `${CANARY} code`, data: { account: CANARY } }),
    );
    await useAccountStore.getState().syncToAutofill();

    expect(readErrorLog().map((e) => e.operation)).toContain("autofill-sync");
    assertNoUserData();
  });

  it("앱 오류 객체가 파일 이름을 들고 있어도", () => {
    recordError(
      Object.assign(new Error(`write ${FILE_NAME}`), { code: "FILE_WRITE_FAILED", fileName: FILE_NAME, operation: CANARY }),
      "vault-save",
    );
    expect(readErrorLog()[0]?.kind).toBe("FILE_WRITE_FAILED");
    assertNoUserData();
  });
});
