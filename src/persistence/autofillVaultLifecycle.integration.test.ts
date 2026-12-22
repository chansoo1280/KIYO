import { describe, it, expect, beforeEach, vi } from "vitest";
import Dexie from "dexie";
import { Capacitor } from "@capacitor/core";
import { db } from "@/database/db";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import {
  activatePlaintextVault,
  closeDataFile,
  createDataFile,
  deleteVault,
  lockVault,
  openImportedDataFile,
  renameVault,
  saveStoresToFile,
  unlockVault,
} from "@/persistence/vaultPersistence";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import type { Account } from "@/models/account";

const syncMock = vi.mocked(KiyoAutofill.syncAccountsFromReact);
const enabledFiles = () => useSettingsStore.getState().autofillEnabledFiles;
const idle = () => vi.waitFor(() => expect(useSessionStore.getState().autofillSyncing).toBe(false));

const newAccount = {
  templateId: "login",
  title: "계정",
  tags: [],
  favorite: false,
  createdAt: 0,
  updatedAt: 0,
  fields: [
    { id: "u", label: "아이디", type: "email", value: "a@b.c", order: 1 },
    { id: "p", label: "비밀번호", type: "password", value: "pw", order: 2 },
  ],
} as Omit<Account, "id">;

const createEmptyVault = async (fileName: string, pin?: string) => {
  await createDataFile(fileName, pin);
  await idle();
  useAccountStore.getState().init([]);
};

describe("볼트와 자동완성 자동 동기화", () => {
  let native: Account[] = [];

  beforeEach(async () => {
    await Dexie.delete("kiyo-db").catch(() => undefined);
    await db.open();
    await db.files.clear();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({ enabled: true, isOurService: true } as never);
    native = [];
    syncMock.mockReset().mockImplementation(async ({ accountsJson }) => {
      native = JSON.parse(accountsJson);
      return { success: true, syncedCount: native.length, errorCount: 0, failedIds: [] };
    });
    vi.mocked(KiyoAutofill.clearAllAccounts).mockReset().mockImplementation(async () => {
      native = [];
      return { deletedCount: 0, success: true };
    });
    useUnsavedChangesStore.getState().reset();
    useSettingsStore.setState({ autofillEnabledFiles: [] });
    useSessionStore.setState({
      activeFileName: null,
      cryptoKey: null,
      salt: null,
      initialized: false,
      autofillSource: null,
      autofillPending: null,
    });
    useAccountStore.setState({ accounts: [] });
  });

  it("새 볼트는 꺼짐이고 계정을 저장해도 보내지 않는다", async () => {
    useSettingsStore.setState({ autofillEnabledFiles: ["v.json"] });
    await createEmptyVault("v.json", "1111");
    expect(enabledFiles()).toEqual([]);
    await useAccountStore.getState().addAccount(newAccount);
    await idle();
    expect(syncMock).not.toHaveBeenCalled();
  });

  it("잠가도 목록이 그대로이고, 다시 풀면 켜진 채로 맞춘다", async () => {
    await createEmptyVault("v.json", "1111");
    useSettingsStore.getState().setAutofillEnabled("v.json", true);
    await useAccountStore.getState().addAccount(newAccount);
    await vi.waitFor(() => expect(native).toHaveLength(1));
    await idle();

    syncMock.mockClear();
    await lockVault();
    await idle();
    expect(syncMock).not.toHaveBeenCalled();
    expect(native).toHaveLength(1);

    await unlockVault("v.json", "1111");
    await vi.waitFor(() => expect(syncMock).toHaveBeenCalledTimes(1));
    expect(enabledFiles()).toEqual(["v.json"]);
    expect(native).toHaveLength(1);
  });

  it("닫으면 목록을 지우고, 다시 고르면 그 볼트의 값이 남아 있다", async () => {
    await createEmptyVault("v.json", "1111");
    useSettingsStore.getState().setAutofillEnabled("v.json", true);
    await useAccountStore.getState().addAccount(newAccount);
    await idle();
    await closeDataFile();
    expect(native).toEqual([]);
    expect(useSessionStore.getState().autofillSource).toBeNull();
    expect(enabledFiles()).toEqual(["v.json"]);
  });

  it("화면마다 다시 읽는 PIN 없는 볼트는 읽을 때마다 동기화하지 않는다", async () => {
    await createEmptyVault("plain.json");
    await idle();
    useSettingsStore.getState().setAutofillEnabled("plain.json", true);
    await activatePlaintextVault("plain.json");
    await idle();
    expect(syncMock).not.toHaveBeenCalled();
  });

  it("가져온 볼트는 꺼짐으로 시작하고 이전 볼트의 계정을 지운다", async () => {
    await createEmptyVault("v.json");
    useSettingsStore.getState().setAutofillEnabled("v.json", true);
    await useAccountStore.getState().addAccount(newAccount);
    await vi.waitFor(() => expect(native).toHaveLength(1));
    const file = JSON.stringify({
      version: 1,
      fileName: "other.json",
      updatedAt: 1,
      accounts: [{ ...newAccount, id: 1 }],
      templates: [],
      metadata: [],
    });
    const opened = await openImportedDataFile(file, "", "other.json");
    await vi.waitFor(() => expect(native).toEqual([]));
    expect(enabledFiles()).toEqual(["v.json"]);
    expect(opened.fileName).toBe("other.json");
  });

  it("이름을 바꾸면 값이 따라가고, 지우면 값도 지운다", async () => {
    await createEmptyVault("old.json");
    useSettingsStore.getState().setAutofillEnabled("old.json", true);
    await useAccountStore.getState().addAccount(newAccount);
    await idle();
    await renameVault("new.json");
    expect(enabledFiles()).toEqual(["new.json"]);
    expect(useSessionStore.getState().autofillSource).toBe("new.json");

    await deleteVault("new.json");
    expect(enabledFiles()).toEqual([]);
  });

  it("저장에 실패했던 변경이 나중에 저장되면 그때 보낸다", async () => {
    await createEmptyVault("v.json");
    useSettingsStore.getState().setAutofillEnabled("v.json", true);
    const put = vi.spyOn(db.files, "put").mockRejectedValue(new Error("disk"));
    await expect(useAccountStore.getState().addAccount(newAccount)).rejects.toBeDefined();
    put.mockRestore();
    await idle();
    expect(syncMock).not.toHaveBeenCalled();

    await saveStoresToFile();
    await vi.waitFor(() => expect(native).toHaveLength(1));
  });
});
