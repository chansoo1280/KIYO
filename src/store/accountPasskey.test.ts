import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { readErrorLog } from "@/errorLog";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import { preparePasskeyAccount, type AccountPasskey } from "@/models/passkey";
import { useAccountStore } from "./accountStore";
import type { Account } from "@/models/account";

vi.mock("@/persistence/persistencePort", () => ({ requestSave: vi.fn().mockResolvedValue(undefined) }));

const marker = "SYNTHETIC-BOUNDARY-MARKER";
const key: AccountPasskey = { id: "test-id", rpId: "example.test", rpName: "테스트", userHandle: "user-id",
  userName: "study", privateKey: marker, createdAt: 100 };
const base: Account = { id: 9, title: "기존", templateId: "login", fields: [
  { id: "u", label: "아이디", type: "email", value: "study", order: 0 },
  { id: "p", label: "비밀번호", type: "password", value: "synthetic-password", order: 1 },
], domain: "example.test", favorite: false, tags: [], createdAt: 1, updatedAt: 2 };
const store = () => useAccountStore.getState();

describe("AccountStore 패스키 경계", () => {
  beforeEach(() => { useAccountStore.setState({ accounts: [] }); vi.clearAllMocks(); });
  afterEach(() => { vi.restoreAllMocks(); });

  it("일반 편집은 추가·삭제 이전에 시작한 옛 폼으로도 현재 패스키를 덮어쓰지 않는다", async () => {
    store().init([{ ...base, passkeys: [key] }]);
    await store().updateAccount({ ...base, passkeys: [], title: "첫 편집" });
    expect(store().getAll()[0]).toMatchObject({ title: "첫 편집", passkeys: [key] });
    store().init([base]);
    await store().updateAccount({ ...base, passkeys: [key], title: "둘째 편집" });
    expect(store().getAll()[0].title).toBe("둘째 편집");
    expect(store().getAll()[0]).not.toHaveProperty("passkeys");
  });

  it("일반 추가로 패스키를 주입할 수 없으며 커밋 대기 중인 계정 번호와 충돌하지 않는다", async () => {
    const pending = preparePasskeyAccount([], key);
    try {
      const added = await store().addAccount({ ...base, passkeys: [key] });
      expect(added.id).not.toBe(pending.account.id);
      expect(store().getAll()[0]).not.toHaveProperty("passkeys");
    } finally { pending.release(); }
  });

  it("실제 네이티브 호출의 JSON, 디버그 조회, 오류 기록에는 키가 없고 원래 계정에는 남는다", async () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    const spy = vi.mocked(KiyoAutofill.syncAccountsFromReact);
    spy.mockResolvedValueOnce({ success: true, syncedCount: 1, errorCount: 0 });
    const nativeError = "synthetic native failure";
    spy.mockRejectedValueOnce(new Error(nativeError));
    const logs = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    logs.forEach((spy) => spy.mockImplementation(() => {}));
    store().init([{ ...base, passkeys: [key] }]);
    await store().syncToAutofill();
    await store().syncToAutofill();
    expect(spy).toHaveBeenCalledTimes(2);
    for (const [args] of spy.mock.calls) {
      const rows = JSON.parse(args.accountsJson);
      expect(rows).toEqual([base]);
      expect(args.accountsJson).not.toContain(marker);
    }
    const debug = (window as unknown as { __KIYO_DEBUG__: { getAccountStore(): { accounts: Account[] } } }).__KIYO_DEBUG__;
    expect(debug.getAccountStore().accounts).toEqual([base]);
    expect(logs[2]).toHaveBeenCalled();
    expect(readErrorLog()).toEqual(expect.arrayContaining([expect.objectContaining({ operation: "autofill-sync" })]));
    expect(JSON.stringify(logs.flatMap((s) => s.mock.calls))).not.toContain(marker);
    expect(JSON.stringify(localStorage)).not.toContain(marker);
    expect(store().getAll()[0].passkeys).toEqual([key]);
  });
});
