import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Account } from "@/models/account";
import type { FieldType } from "@/models/fieldTypes";

vi.mock("@/persistence/persistencePort", () => ({
  requestSave: vi.fn(),
}));

import { requestSave } from "@/persistence/persistencePort";
import { useAccountStore } from "@/store/accountStore";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import { useSettingsStore } from "@/store/settingsStore";

const mockAccount: Omit<Account, "id"> = {
  templateId: "default",
  title: "Test Account",
  tags: [],
  favorite: false,
  fields: [
    { id: "f1", accountId: undefined, label: "이메일", type: "email" as FieldType, value: "test@example.com", order: 1 },
    { id: "f2", accountId: undefined, label: "비밀번호", type: "password" as FieldType, value: "secret123", order: 2 },
  ],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

describe("accountStore - syncStatus / syncError", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAccountStore.setState({
      accounts: [],
      syncStatus: "idle",
      syncError: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("초기 syncStatus는 'idle', syncError는 null", () => {
    const state = useAccountStore.getState();
    expect(state.syncStatus).toBe("idle");
    expect(state.syncError).toBe(null);
  });

  it("addAccount 성공 시 syncStatus가 'syncing' → 'synced'로 전이", async () => {
    (requestSave as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    await useAccountStore.getState().addAccount(mockAccount);

    expect(useAccountStore.getState().syncStatus).toBe("synced");
    expect(useAccountStore.getState().syncError).toBe(null);
    expect(requestSave).toHaveBeenCalledTimes(1);
  });

  it("addAccount 실패 시 syncStatus가 'failed', syncError에 메시지 저장", async () => {
    const error = new Error("IndexedDB write failed");
    (requestSave as ReturnType<typeof vi.fn>).mockRejectedValue(error);

    await expect(
      useAccountStore.getState().addAccount(mockAccount)
    ).rejects.toThrow("IndexedDB write failed");

    expect(useAccountStore.getState().syncStatus).toBe("failed");
    expect(useAccountStore.getState().syncError).toBe("IndexedDB write failed");
  });

  it("updateAccount 성공 시 syncStatus가 'synced'로 전이", async () => {
    (requestSave as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    useAccountStore.getState().init([
      { ...mockAccount, id: 1 },
    ]);

    await useAccountStore.getState().updateAccount({ ...mockAccount, id: 1 });

    expect(useAccountStore.getState().syncStatus).toBe("synced");
    expect(requestSave).toHaveBeenCalledTimes(1);
  });

  it("deleteAccount 성공 시 syncStatus가 'synced'로 전이", async () => {
    (requestSave as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    useAccountStore.getState().init([
      { ...mockAccount, id: 1 },
    ]);

    await useAccountStore.getState().deleteAccount(1);

    expect(useAccountStore.getState().syncStatus).toBe("synced");
    expect(requestSave).toHaveBeenCalledTimes(1);
  });

  it("clearAccounts 성공 시 syncStatus가 'synced'로 전이", async () => {
    (requestSave as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    useAccountStore.getState().init([
      { ...mockAccount, id: 1 },
    ]);

    await useAccountStore.getState().clearAccounts();

    expect(useAccountStore.getState().syncStatus).toBe("synced");
    expect(requestSave).toHaveBeenCalledTimes(1);
  });
});

describe("accountStore - retrySave", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAccountStore.setState({ accounts: [], syncStatus: "failed", syncError: "이전 실패" });
  });

  it("저장을 다시 요청하고 성공하면 synced로 바꾼다", async () => {
    (requestSave as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    await useAccountStore.getState().retrySave();

    expect(requestSave).toHaveBeenCalledTimes(1);
    expect(useAccountStore.getState().syncStatus).toBe("synced");
    expect(useAccountStore.getState().syncError).toBe(null);
  });

  it("다시 실패하면 예외 없이 failed와 새 메시지를 남긴다", async () => {
    (requestSave as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("디스크 가득 참"));

    await useAccountStore.getState().retrySave();

    expect(useAccountStore.getState().syncStatus).toBe("failed");
    expect(useAccountStore.getState().syncError).toBe("디스크 가득 참");
  });
});

describe("accountStore - getAutofillAccounts", () => {
  it("숨김 텍스트 필드는 자동완성 비밀번호로 쓰지 않는다", async () => {
    useAccountStore.getState().init([
      {
        ...mockAccount,
        id: 1,
        title: "카드",
        fields: [
          { id: "c1", label: "카드명", type: "text", value: "My Card", order: 1 },
          { id: "c2", label: "CVC", type: "secret", value: "123", order: 2 },
        ],
      },
      {
        ...mockAccount,
        id: 2,
        title: "로그인",
        domain: "example.com",
        fields: [
          { id: "l1", label: "아이디/이메일", type: "email", value: "me@example.com", order: 1 },
          { id: "l2", label: "비밀번호", type: "password", value: "pw-1234", order: 2 },
          { id: "l3", label: "API Key", type: "secret", value: "sk-xyz", order: 3 },
        ],
      },
    ]);

    const result = await useAccountStore.getState().getAutofillAccounts();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ title: "로그인", username: "me@example.com", password: "pw-1234" });
  });

  it("autofillEnabled: false 계정은 getAutofillAccounts에서 빠진다", async () => {
    useAccountStore.getState().init([
      { ...mockAccount, id: 1, autofillEnabled: true, domain: "a.com" },
      { ...mockAccount, id: 2, autofillEnabled: false, domain: "b.com" },
      { ...mockAccount, id: 3, domain: "c.com" },
    ]);
    const result = await useAccountStore.getState().getAutofillAccounts();
    expect(result).toHaveLength(2);
    expect(result.map((a) => a.domain).sort()).toEqual(["a.com", "c.com"]);
  });
});

describe("accountStore - syncToAutofill", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (Capacitor.getPlatform as ReturnType<typeof vi.fn>).mockReturnValue("android");
    useSettingsStore.getState().setAutofillEnabled(true);
    vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({
      enabled: true,
      isOurService: true,
    } as never);
    vi.mocked(KiyoAutofill.syncAccountsFromReact).mockResolvedValue({
      success: true,
      syncedCount: 0,
      errorCount: 0,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("꺼진 계정 없이 동기화 목록을 보낸다", async () => {
    useAccountStore.getState().init([
      { ...mockAccount, id: 1, autofillEnabled: true },
      { ...mockAccount, id: 2, autofillEnabled: false },
      { ...mockAccount, id: 3 },
    ]);

    await useAccountStore.getState().syncToAutofill();

    const syncMock = vi.mocked(KiyoAutofill.syncAccountsFromReact);
    expect(syncMock).toHaveBeenCalledTimes(1);
    const call = syncMock.mock.calls[0][0];
    const parsed = JSON.parse(call.accountsJson);
    expect(parsed).toHaveLength(2);
    expect(parsed.map((a: { id: number }) => a.id)).toEqual([1, 3]);
  });
});
