import { describe, it, expect, beforeEach, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill, type SyncAccountsResult } from "@/plugins/kiyoautofill";
import { clearAutofillOnClose, runAutofillSync } from "@/persistence/autofillSync";
import { registerSaveHandler } from "@/persistence/persistencePort";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import type { Account } from "@/models/account";

const syncMock = vi.mocked(KiyoAutofill.syncAccountsFromReact);
const clearMock = vi.mocked(KiyoAutofill.clearAllAccounts);
const statusMock = vi.mocked(KiyoAutofill.isAutofillEnabled);

const account = (id: number, password = "pw"): Account => ({
  id,
  templateId: "login",
  title: `계정 ${id}`,
  tags: [],
  favorite: false,
  createdAt: 0,
  updatedAt: 0,
  fields: [
    { id: "u", label: "아이디", type: "email", value: `user${id}@example.com`, order: 1 },
    { id: "p", label: "비밀번호", type: "password", value: password, order: 2 },
  ],
});

let native: Account[] = [];
let deviceAuthValid = true;
let userApproves = true;
let prompts = 0;

const session = () => useSessionStore.getState();
const setService = (isOurService: boolean) =>
  statusMock.mockResolvedValue({ enabled: isOurService, isOurService } as never);

const openVault = (fileName: string, accounts: Account[]) => {
  useAccountStore.getState().init(accounts);
  useSessionStore.setState({ activeFileName: fileName, salt: null, cryptoKey: null, initialized: true });
};

describe("autofillSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    native = [];
    deviceAuthValid = true;
    userApproves = true;
    prompts = 0;
    syncMock.mockReset().mockImplementation(async ({ accountsJson, promptAuth }) => {
      if (!deviceAuthValid) {
        if (promptAuth) prompts++;
        if (!promptAuth || !userApproves) {
          return { success: false, authRequired: true, syncedCount: 0, errorCount: 0 };
        }
        deviceAuthValid = true;
      }
      native = JSON.parse(accountsJson);
      return { success: true, syncedCount: native.length, errorCount: 0, failedIds: [] };
    });
    clearMock.mockReset().mockImplementation(async () => {
      if (!deviceAuthValid) return { deletedCount: 0, success: false, authRequired: true };
      const deletedCount = native.length;
      native = [];
      return { deletedCount, success: true };
    });
    setService(true);
    registerSaveHandler(async () => undefined);
    useUnsavedChangesStore.getState().reset();
    useSettingsStore.setState({ autofillEnabledFiles: ["a.json"] });
    useSessionStore.setState({
      autofillSource: null,
      autofillPending: null,
      autofillSyncing: false,
      autofillFailedAccountIds: [],
      lastSyncTime: null,
      lastSyncedAutofillCount: null,
      lastSyncError: null,
    });
    openVault("a.json", [account(1), account(2)]);
  });

  it("켜진 볼트를 열면 계정을 보내고 결과를 기록한다", async () => {
    const result = await runAutofillSync("open");
    expect(result).toEqual({ status: "synced", syncedCount: 2, errorCount: 0 });
    expect(native.map((a) => a.id)).toEqual([1, 2]);
    expect(session()).toMatchObject({
      autofillSource: "a.json",
      autofillPending: null,
      autofillSyncing: false,
      lastSyncedAutofillCount: 2,
    });
    expect(session().lastSyncTime).not.toBeNull();
  });

  it("계정을 고치거나 지워 저장하면 자동으로 반영된다", async () => {
    await runAutofillSync("open");
    await useAccountStore.getState().updateAccount(account(1, "new-pw"));
    await vi.waitFor(() => expect(native[0]?.fields[1].value).toBe("new-pw"));
    await useAccountStore.getState().deleteAccount(2);
    await vi.waitFor(() => expect(native.map((a) => a.id)).toEqual([1]));
  });

  it("볼트 저장이 실패하면 보내지 않는다", async () => {
    await runAutofillSync("open");
    registerSaveHandler(async () => {
      useUnsavedChangesStore.getState().markSaveFailed("x");
      throw new Error("save failed");
    });
    await expect(useAccountStore.getState().updateAccount(account(1, "unsaved"))).rejects.toThrow();
    expect((await runAutofillSync("manual")).status).toBe("unsaved");
    expect(native[0].fields[1].value).toBe("pw");
    expect(session().autofillPending).toBe("waiting");
  });

  it("저장은 동기화가 끝나기를 기다리지 않는다", async () => {
    let finish: (value: SyncAccountsResult) => void = () => undefined;
    syncMock.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await useAccountStore.getState().addAccount(account(0));
    expect(useAccountStore.getState().accounts).toHaveLength(3);
    await vi.waitFor(() => expect(syncMock).toHaveBeenCalled());
    finish({ success: true, syncedCount: 3, errorCount: 0 });
    await vi.waitFor(() => expect(session().autofillSyncing).toBe(false));
  });

  it("두 볼트를 번갈아 열면 켜진 볼트의 계정만 있다", async () => {
    for (let i = 0; i < 5; i++) {
      openVault("a.json", [account(1)]);
      await runAutofillSync("open");
      expect(native.map((a) => a.id)).toEqual([1]);
      openVault("b.json", [account(9)]);
      await runAutofillSync("open");
      expect(native).toEqual([]);
      expect(session()).toMatchObject({ autofillSource: null, autofillPending: null });
    }
  });

  it("켜진 볼트에 대상 계정이 없으면 목록을 비운다", async () => {
    await runAutofillSync("open");
    openVault("a.json", []);
    await runAutofillSync("change");
    expect(native).toEqual([]);
    expect(session().autofillSource).toBe("a.json");
  });

  it("잠기면 메모리의 빈 목록을 보내지 않는다", async () => {
    await runAutofillSync("open");
    syncMock.mockClear();
    useAccountStore.setState({ accounts: [] });
    useSessionStore.setState({ salt: new Uint8Array(16), cryptoKey: null, initialized: false });
    expect((await runAutofillSync("change")).status).toBe("skipped");
    expect(syncMock).not.toHaveBeenCalled();
    expect(native).toHaveLength(2);
  });

  it("상태를 확인하는 사이에 잠겨도 보내지 않고 반영 대기로 남긴다", async () => {
    await runAutofillSync("open");
    syncMock.mockClear();
    statusMock.mockImplementationOnce(async () => {
      useAccountStore.setState({ accounts: [] });
      useSessionStore.setState({ initialized: false });
      return { enabled: true, isOurService: true } as never;
    });
    await runAutofillSync("change");
    expect(syncMock).not.toHaveBeenCalled();
    expect(session().autofillPending).toBe("waiting");
  });

  it("인증을 취소하면 반영 대기로 두고, 다음 변경 때 다시 묻는다", async () => {
    await runAutofillSync("open");
    deviceAuthValid = false;
    userApproves = false;
    expect((await runAutofillSync("change")).status).toBe("authRequired");
    expect(prompts).toBe(1);
    expect(session()).toMatchObject({ autofillSource: "a.json", autofillPending: "waiting" });

    userApproves = true;
    expect((await runAutofillSync("change")).status).toBe("synced");
    expect(prompts).toBe(2);
    expect(session().autofillPending).toBeNull();
  });

  it("인증 창이 떠 있는 동안 생긴 변경은 취소하면 다시 묻지 않는다", async () => {
    await runAutofillSync("open");
    syncMock.mockClear();
    let cancelPrompt: () => void = () => undefined;
    const cancelled = { success: false, authRequired: true, syncedCount: 0, errorCount: 0 };
    syncMock
      .mockImplementationOnce(() => new Promise((resolve) => { cancelPrompt = () => resolve(cancelled); }))
      .mockResolvedValue(cancelled);
    const first = runAutofillSync("change");
    await vi.waitFor(() => expect(syncMock).toHaveBeenCalledTimes(1));
    const second = runAutofillSync("change");
    cancelPrompt();
    await Promise.all([first, second]);
    expect(syncMock.mock.calls.map(([options]) => options.promptAuth)).toEqual([true, false]);
    expect(session().autofillPending).toBe("waiting");
  });

  it("바뀐 것이 없는 볼트를 다시 열면 인증 창을 띄우지 않는다", async () => {
    await runAutofillSync("open");
    deviceAuthValid = false;
    await runAutofillSync("open");
    expect(prompts).toBe(0);
    expect(session().autofillPending).toBeNull();
  });

  it("꺼진 볼트를 열 때 남은 계정이 있으면 인증을 묻고, 없으면 네이티브를 부르지 않는다", async () => {
    await runAutofillSync("open");
    deviceAuthValid = false;
    userApproves = false;
    openVault("b.json", [account(9)]);
    await runAutofillSync("open");
    expect(prompts).toBe(1);
    expect(session()).toMatchObject({ autofillSource: "a.json", autofillPending: "waiting" });

    userApproves = true;
    expect((await runAutofillSync("manual")).status).toBe("cleared");
    syncMock.mockClear();
    await runAutofillSync("change");
    await runAutofillSync("open");
    expect(syncMock).not.toHaveBeenCalled();
  });

  it("KIYO가 자동완성 서비스가 아니면 자동으로 보내지 않고, 수동은 보낸다", async () => {
    setService(false);
    expect((await runAutofillSync("change")).status).toBe("skipped");
    expect(syncMock).not.toHaveBeenCalled();
    expect(session().autofillPending).toBeNull();
    expect((await runAutofillSync("manual")).status).toBe("synced");
  });

  it("동시에 여러 번 요청해도 한 번에 하나만 보내고 마지막 상태가 남는다", async () => {
    let running = 0;
    let maxRunning = 0;
    syncMock.mockImplementation(async ({ accountsJson }) => {
      maxRunning = Math.max(maxRunning, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      native = JSON.parse(accountsJson);
      running--;
      return { success: true, syncedCount: native.length, errorCount: 0 };
    });
    const first = runAutofillSync("change");
    await vi.waitFor(() => expect(syncMock).toHaveBeenCalledTimes(1));
    useAccountStore.getState().init([account(1)]);
    const later = [runAutofillSync("change"), runAutofillSync("change")];
    useAccountStore.getState().init([account(3)]);
    await Promise.all([first, ...later]);
    expect(maxRunning).toBe(1);
    expect(syncMock).toHaveBeenCalledTimes(2);
    expect(native.map((a) => a.id)).toEqual([3]);
  });

  it("일부 계정만 실패하면 어느 계정인지 메모리에 두고 잠글 때 지운다", async () => {
    syncMock.mockResolvedValue({ success: false, syncedCount: 1, errorCount: 1, failedIds: [2] });
    expect(await runAutofillSync("change")).toEqual({ status: "partial", syncedCount: 1, errorCount: 1 });
    expect(session()).toMatchObject({ autofillFailedAccountIds: [2], autofillPending: "failed" });
    expect(localStorage.getItem("kiyo-session")).not.toContain("autofillFailedAccountIds");
    await session().clearCryptoKey();
    expect(session().autofillFailedAccountIds).toEqual([]);
  });

  it("네이티브 오류는 실패로 두고 저장은 성공으로 남는다", async () => {
    syncMock.mockRejectedValue(new Error("boom"));
    await useAccountStore.getState().addAccount(account(0));
    await vi.waitFor(() => expect(session().autofillPending).toBe("failed"));
    expect(useAccountStore.getState().syncStatus).toBe("synced");
  });

  it("볼트를 닫을 때 지우지 못하면 반영 대기로 남긴다", async () => {
    await runAutofillSync("open");
    deviceAuthValid = false;
    await session().clearSession();
    await clearAutofillOnClose();
    expect(prompts).toBe(0);
    expect(session()).toMatchObject({ autofillSource: "a.json", autofillPending: "waiting" });

    deviceAuthValid = true;
    await clearAutofillOnClose();
    expect(native).toEqual([]);
    expect(session()).toMatchObject({ autofillSource: null, autofillPending: null, lastSyncTime: null });
  });

  it("Android가 아니면 아무것도 하지 않는다", async () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue("web");
    expect((await runAutofillSync("manual")).status).toBe("skipped");
    expect(statusMock).not.toHaveBeenCalled();
  });
});
