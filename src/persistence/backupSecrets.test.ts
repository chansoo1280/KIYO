import { describe, it, expect, vi, beforeEach } from "vitest";

const store = new Map<string, string>();
vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    set: vi.fn(async ({ name, value }: { name: string; value: string }) => {
      store.set(name, value);
    }),
    get: vi.fn(async ({ name }: { name: string }) => ({ value: store.get(name) ?? null })),
    remove: vi.fn(async ({ name }: { name: string }) => {
      store.delete(name);
    }),
    removeByPrefix: vi.fn(async ({ prefix }: { prefix: string }) => {
      for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.delete(k);
    }),
  },
}));

const deriveMock = vi.fn(async (pin: string, pw: string) =>
  new TextEncoder().encode(`${pin}|${pw}`.padEnd(32, "x").slice(0, 32)),
);
vi.mock("@/crypto/backupEncryption", () => ({
  deriveBackupKeyBytes: (pin: string, pw: string) => deriveMock(pin, pw),
}));

let autoBackupEnabled = true;
vi.mock("@/store/settingsStore", () => ({
  useSettingsStore: { getState: () => ({ autoBackupEnabled }) },
}));

import {
  clearBackupKeyCache,
  clearBackupSecrets,
  ensureBackupKeyWithPin,
  getBackupPassword,
  getBackupKey,
  hasBackupKey,
  moveBackupKey,
  rotateBackupKeyForNewPin,
  setBackupPassword,
} from "./backupSecrets";

describe("backupSecrets", () => {
  beforeEach(() => {
    store.clear();
    clearBackupKeyCache();
    deriveMock.mockClear();
    autoBackupEnabled = true;
  });

  it("비밀번호를 설정하면 현재 볼트 키를 만들고 다른 볼트 키는 지운다", async () => {
    await setBackupPassword("a.json", "1111", "pw1");
    await ensureBackupKeyWithPin("b.json", "2222");
    expect(await hasBackupKey("b.json")).toBe(true);

    await setBackupPassword("a.json", "1111", "pw2");
    clearBackupKeyCache();
    expect(await getBackupPassword()).toBe("pw2");
    expect(await hasBackupKey("a.json")).toBe(true);
    expect(await hasBackupKey("b.json")).toBe(false);
  });

  it("PIN 잠금 해제 시 키가 없을 때만 만든다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    deriveMock.mockClear();
    await ensureBackupKeyWithPin("a.json", "1111");
    expect(deriveMock).not.toHaveBeenCalled();

    await ensureBackupKeyWithPin("c.json", "3333");
    expect(deriveMock).toHaveBeenCalledWith("3333", "pw");
  });

  it("자동백업이 꺼져 있으면 키를 만들지 않는다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    autoBackupEnabled = false;
    await ensureBackupKeyWithPin("c.json", "3333");
    expect(await hasBackupKey("c.json")).toBe(false);
  });

  it("PIN을 바꾸면 새 PIN으로 키를 다시 만든다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    deriveMock.mockClear();
    await rotateBackupKeyForNewPin("a.json", "9999");
    expect(deriveMock).toHaveBeenCalledWith("9999", "pw");
  });

  it("자동백업을 끄면 비밀번호와 키를 모두 지운다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    await clearBackupSecrets();
    expect(await getBackupPassword()).toBeNull();
    expect(await hasBackupKey("a.json")).toBe(false);
    expect(store.size).toBe(0);
  });

  it("이름을 바꾸면 키를 PIN 없이 새 이름으로 옮기고 옛 이름 키는 지운다", async () => {
    await setBackupPassword("old.json", "1111", "pw");
    const original = await getBackupKey("old.json");
    deriveMock.mockClear();

    await moveBackupKey("old.json", "new.json");
    clearBackupKeyCache();

    expect(deriveMock).not.toHaveBeenCalled();
    expect(await hasBackupKey("old.json")).toBe(false);
    const moved = await getBackupKey("new.json");
    expect(Array.from(moved!.keyBytes)).toEqual(Array.from(original!.keyBytes));
    expect(Array.from(moved!.salt)).toEqual(Array.from(original!.salt));
  });

  it("옛 이름 키가 없으면 아무것도 만들지 않는다", async () => {
    await moveBackupKey("none.json", "new.json");
    expect(await hasBackupKey("new.json")).toBe(false);
  });
});
