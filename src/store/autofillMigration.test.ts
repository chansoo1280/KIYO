import { describe, it, expect, beforeEach, vi } from "vitest";

const write = (key: string, state: unknown) =>
  localStorage.setItem(key, JSON.stringify({ state, version: 0 }));

const loadStores = async () => {
  vi.resetModules();
  const settings = await import("@/store/settingsStore");
  const session = await import("@/store/sessionStore");
  return {
    settings: settings.useSettingsStore.getState(),
    session: session.useSessionStore.getState(),
  };
};

describe("자동완성 사용 값 옮기기", () => {
  beforeEach(() => localStorage.clear());

  it("켜 두었던 기기에서는 쓰던 파일만 켜짐으로 이어받고 다음에 열 때 다시 맞춘다", async () => {
    write("kiyo-settings", { theme: "dark", autoLockTimeout: "1m", autofillEnabled: true });
    write("kiyo-session", { activeFileName: "a.json", salt: null, lastSyncTime: 1, lastSyncedAutofillCount: 3 });
    const { settings, session } = await loadStores();
    expect(settings.autofillEnabledFiles).toEqual(["a.json"]);
    expect(settings.autoLockTimeout).toBe("1m");
    expect(session).toMatchObject({ activeFileName: "a.json", lastSyncedAutofillCount: 3 });
    expect(session.autofillSource).not.toBeNull();
    expect(session.autofillSource).not.toBe("a.json");
  });

  it("꺼 두었거나 쓰던 파일이 없으면 모두 꺼짐이다", async () => {
    write("kiyo-settings", { autofillEnabled: false });
    write("kiyo-session", { activeFileName: "a.json", lastSyncTime: null });
    const off = await loadStores();
    expect(off.settings.autofillEnabledFiles).toEqual([]);
    expect(off.session.autofillSource).toBeNull();

    localStorage.clear();
    write("kiyo-settings", { autofillEnabled: true });
    expect((await loadStores()).settings.autofillEnabledFiles).toEqual([]);
  });

  it("옮긴 뒤에는 저장된 값을 그대로 읽는다", async () => {
    write("kiyo-settings", { autofillEnabled: true });
    write("kiyo-session", { activeFileName: "a.json", lastSyncTime: 1 });
    const { settings, session } = await loadStores();
    settings.setAutofillEnabled("b.json", true);
    session.setAutofillState({ autofillSource: "b.json", autofillPending: "waiting", autofillFailedAccountIds: [1] });
    const again = await loadStores();
    expect(again.settings.autofillEnabledFiles).toEqual(["a.json", "b.json"]);
    expect(again.session).toMatchObject({
      autofillSource: "b.json",
      autofillPending: "waiting",
      autofillFailedAccountIds: [],
    });
  });
});
