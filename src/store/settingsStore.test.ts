import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "@testing-library/react";

const mockLocalStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();

Object.defineProperty(global, "localStorage", { value: mockLocalStorage, writable: true });

describe("settingsStore - autoBackup fields", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockLocalStorage.clear();
    vi.resetModules();
  });

  afterEach(() => {
    vi.useRealTimers();
  });


  it("기존 설정에는 패스키 허용 목록이 없어도 기본 켜짐이며 자동완성 설정과 독립적으로 저장한다", async () => {
    mockLocalStorage.setItem("kiyo-settings", JSON.stringify({
      state: { autofillEnabledFiles: ["a.json"] }, version: 1,
    }));
    const { useSettingsStore: store, isPasskeyEnabledForFile } = await import("@/store/settingsStore");
    expect(isPasskeyEnabledForFile(store.getState(), "a.json")).toBe(true);
    expect(isPasskeyEnabledForFile(store.getState(), "b.json")).toBe(true);
    store.getState().setPasskeyEnabled("a.json", false);
    expect(isPasskeyEnabledForFile(store.getState(), "a.json")).toBe(false);
    expect(isPasskeyEnabledForFile(store.getState(), "b.json")).toBe(true);
    expect(store.getState().autofillEnabledFiles).toEqual(["a.json"]);
    expect(JSON.parse(mockLocalStorage.getItem("kiyo-settings")!).state.passkeyDisabledFiles).toEqual(["a.json"]);
    store.getState().setPasskeyEnabled("a.json", true);
    expect(isPasskeyEnabledForFile(store.getState(), "a.json")).toBe(true);
    expect(JSON.parse(mockLocalStorage.getItem("kiyo-settings")!).state.passkeyDisabledFiles).toEqual([]);
  });
  it("저장된 설정이 없으면 자동 잠금 기본값은 30분", async () => {
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    expect(store.getState().autoLockTimeout).toBe("30m");
  });

  it("이미 저장된 자동 잠금 값은 그대로 유지", async () => {
    mockLocalStorage.setItem(
      "kiyo-settings",
      JSON.stringify({ state: { autoLockTimeout: "none" }, version: 0 }),
    );
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    expect(store.getState().autoLockTimeout).toBe("none");
  });

  it("autoBackupEnabled와 autoBackupUri 초기값이 false/null", async () => {
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    const state = store.getState();

    expect(state.autoBackupEnabled).toBe(false);
    expect(state.autoBackupUri).toBe(null);
  });

  it("setAutoBackupEnabled가 상태를 변경하고 persist함", async () => {
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    
    await act(async () => {
      await store.getState().setAutoBackupEnabled(true);
    });

    const state = store.getState();
    expect(state.autoBackupEnabled).toBe(true);
    
    const stored = JSON.parse(mockLocalStorage.getItem("kiyo-settings") || "{}");
    expect(stored.state.autoBackupEnabled).toBe(true);
  });

  it("setAutoBackupUri가 상태를 변경하고 persist함", async () => {
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    const testUri = "content://com.android.externalstorage.documents/tree/test%3Abackup";

    await act(async () => {
      await store.getState().setAutoBackupUri(testUri);
    });

    const state = store.getState();
    expect(state.autoBackupUri).toBe(testUri);
    
    const stored = JSON.parse(mockLocalStorage.getItem("kiyo-settings") || "{}");
    expect(stored.state.autoBackupUri).toBe(testUri);
  });

  it("autoBackup 필드들이 partialize에 포함됨", async () => {
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    
    await act(async () => {
      await store.getState().setAutoBackupEnabled(true);
      await store.getState().setAutoBackupUri("content://test/uri");
    });

    const stored = JSON.parse(mockLocalStorage.getItem("kiyo-settings") || "{}");
    expect(stored.state.autoBackupEnabled).toBe(true);
    expect(stored.state.autoBackupUri).toBe("content://test/uri");
  });

  it("autoBackupEnabled false 설정 시 autoBackupUri 유지됨", async () => {
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    
    await act(async () => {
      await store.getState().setAutoBackupUri("content://test/uri");
      await store.getState().setAutoBackupEnabled(true);
      await store.getState().setAutoBackupEnabled(false);
    });

    const state = store.getState();
    expect(state.autoBackupEnabled).toBe(false);
    expect(state.autoBackupUri).toBe("content://test/uri");
  });
});
describe("settingsStore - 첫 실행 테마", () => {
  const setSystemDark = (dark: boolean) => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: dark && query === "(prefers-color-scheme: dark)",
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
  };

  beforeEach(() => {
    mockLocalStorage.clear();
    vi.resetModules();
    document.documentElement.classList.remove("light", "dark");
  });

  afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
  });

  it("저장값이 없고 시스템이 다크면 theme은 dark이고 html에 dark 클래스가 붙는다", async () => {
    setSystemDark(true);
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    expect(store.getState().theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("light")).toBe(false);
  });

  it("저장값이 없고 시스템이 라이트면 theme은 light이고 html에 light 클래스가 붙는다", async () => {
    setSystemDark(false);
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    expect(store.getState().theme).toBe("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);
  });

  it("저장된 테마가 있으면 시스템 설정보다 우선한다", async () => {
    setSystemDark(true);
    mockLocalStorage.setItem(
      "kiyo-settings",
      JSON.stringify({ state: { theme: "light" }, version: 0 }),
    );
    const { useSettingsStore: store } = await import("@/store/settingsStore");
    expect(store.getState().theme).toBe("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
