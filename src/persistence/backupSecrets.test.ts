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

import { KiyoBackupSecret } from "@/plugins/kiyobackupsecret";
import {
  removeBackupKey,
  clearBackupKeyCache,
  clearBackupSecrets,
  createBackupKey,
  ensureBackupKeyWithPin,
  getBackupPassword,
  getBackupPasswordSetAt,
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

  it("PIN 잠금 해제로 키를 새로 만들었을 때만 true를 돌려준다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    expect(await ensureBackupKeyWithPin("a.json", "1111")).toBe(false);
    expect(await ensureBackupKeyWithPin("b.json", "2222")).toBe(true);
    expect(await ensureBackupKeyWithPin("b.json", "2222")).toBe(false);
  });

  it("같은 이름의 옛 키를 지우면 새 PIN으로 다시 만든다 (삭제 후 같은 이름 재사용)", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    await ensureBackupKeyWithPin("v.json", "1111");
    const stale = await getBackupKey("v.json");

    await removeBackupKey("v.json");
    clearBackupKeyCache();
    expect(await ensureBackupKeyWithPin("v.json", "9999")).toBe(true);
    const fresh = await getBackupKey("v.json");
    expect(Array.from(fresh!.keyBytes)).not.toEqual(Array.from(stale!.keyBytes));
    expect(deriveMock).toHaveBeenLastCalledWith("9999", "pw");
  });

  it("키를 만드는 동안 비밀번호가 바뀌면 옛 비밀번호로 만든 키를 버린다", async () => {
    await setBackupPassword("a.json", "1111", "old");
    let release!: () => void;
    deriveMock.mockImplementationOnce(
      (pin: string, pw: string) =>
        new Promise((resolve) => {
          release = () => resolve(new TextEncoder().encode(`${pin}|${pw}`.padEnd(32, "x").slice(0, 32)));
        }),
    );
    const pending = ensureBackupKeyWithPin("b.json", "2222");
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));

    await setBackupPassword("a.json", "1111", "new");
    release();

    expect(await pending).toBe(false);
    clearBackupKeyCache();
    expect(await hasBackupKey("b.json")).toBe(false);
    expect(await hasBackupKey("a.json")).toBe(true);
  });

  it("비밀번호를 정한 시각을 저장하고, 끄면 같이 지운다", async () => {
    const before = Date.now();
    await setBackupPassword("a.json", "1111", "pw");
    const setAt = await getBackupPasswordSetAt();
    expect(setAt).toBeGreaterThanOrEqual(before);

    await clearBackupSecrets();
    expect(await getBackupPasswordSetAt()).toBeNull();
  });

  it("createBackupKey는 같은 이름의 기존 키를 덮어쓴다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    const first = await getBackupKey("a.json");
    const second = await createBackupKey("a.json", "3333", "pw");
    clearBackupKeyCache();
    const stored = await getBackupKey("a.json");
    expect(Array.from(stored!.salt)).toEqual(Array.from(second!.salt));
    expect(Array.from(stored!.salt)).not.toEqual(Array.from(first!.salt));
  });

  it("비밀번호를 바꾸면 다른 볼트의 메모리 속 옛 키도 버린다", async () => {
    await setBackupPassword("a.json", "1111", "pw1");
    await ensureBackupKeyWithPin("b.json", "2222");
    expect(await getBackupKey("b.json")).not.toBeNull();

    await setBackupPassword("a.json", "1111", "pw2");

    expect(await getBackupKey("b.json")).toBeNull();
  });

  it("한 번 읽은 키는 메모리에서 꺼내고 보안 저장소를 다시 읽지 않는다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    clearBackupKeyCache();
    const get = vi.mocked(KiyoBackupSecret.get);

    const first = await getBackupKey("a.json");
    get.mockClear();
    const second = await getBackupKey("a.json");

    expect(second).toBe(first);
    expect(get).not.toHaveBeenCalled();
  });

  it("새로 만든 키는 바로 메모리에서 꺼낸다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    const get = vi.mocked(KiyoBackupSecret.get);
    get.mockClear();

    expect(await getBackupKey("a.json")).not.toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("PIN을 바꿀 때 비밀번호가 없으면 옛 PIN으로 만든 키를 지운다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    store.delete("autoBackup.password");

    await rotateBackupKeyForNewPin("a.json", "9999");

    clearBackupKeyCache();
    expect(await hasBackupKey("a.json")).toBe(false);
    expect(deriveMock).not.toHaveBeenCalledWith("9999", expect.anything());
  });

  it("같은 이름으로 옮기면 키를 그대로 둔다", async () => {
    await setBackupPassword("a.json", "1111", "pw");
    const before = await getBackupKey("a.json");

    await moveBackupKey("a.json", "a.json");

    clearBackupKeyCache();
    const after = await getBackupKey("a.json");
    expect(Array.from(after!.keyBytes)).toEqual(Array.from(before!.keyBytes));
  });

  it("이름을 바꾸면 메모리 속 키도 새 이름으로 옮기고 옛 이름에서는 지운다", async () => {
    await setBackupPassword("old.json", "1111", "pw");
    const original = await getBackupKey("old.json");
    const get = vi.mocked(KiyoBackupSecret.get);

    await moveBackupKey("old.json", "new.json");
    get.mockClear();

    expect(await getBackupKey("new.json")).toBe(original);
    expect(get).not.toHaveBeenCalled();
    expect(await getBackupKey("old.json")).toBeNull();
  });

  it("자동백업이 꺼져 있거나 비밀번호가 없으면 false를 돌려주고 키를 만들지 않는다", async () => {
    autoBackupEnabled = false;
    expect(await ensureBackupKeyWithPin("c.json", "3333")).toBe(false);

    autoBackupEnabled = true;
    expect(await ensureBackupKeyWithPin("c.json", "3333")).toBe(false);
    expect(deriveMock).not.toHaveBeenCalled();
    expect(await hasBackupKey("c.json")).toBe(false);
  });
});
