import { Capacitor } from "@capacitor/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptData, encryptData, isEncryptedKiyoVaultData } from "@/crypto/encryption";
import { decryptExportData, isEncryptedKiyoExportData } from "@/crypto/exportEncryption";
import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import * as externalFile from "@/files/externalFile";
import type { Account } from "@/models/account";
import type { KiyoVaultData } from "@/models/vault";
import { clearBackupKeyCache, setBackupPassword } from "@/persistence/backupSecrets";
import { commitPasskey, removePasskey } from "@/persistence/passkeyVault";
import {
  backupDataFile, changePin, closeDataFile, createDataFile, deleteVault, lockVault,
  openImportedDataFile, renameVault, saveStoresToFile, setupVaultSession, unlockVault,
} from "@/persistence/vaultPersistence";
import { useAccountStore } from "@/store/accountStore";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { createTestAccount } from "@/test/fixtures/accountFixtures";
const secrets = vi.hoisted(() => new Map<string, string>());
vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    get: async ({ name }: { name: string }) => ({ value: secrets.get(name) ?? null }),
    set: async ({ name, value }: { name: string; value: string }) => { secrets.set(name, value); },
    remove: async ({ name }: { name: string }) => { secrets.delete(name); },
    removeByPrefix: async ({ prefix }: { prefix: string }) => {
      for (const key of [...secrets.keys()]) if (key.startsWith(prefix)) secrets.delete(key);
    },
  },
}));

const FILE = "passkey-synthetic.json";
const PIN = "7319";
const OTHER = "other-synthetic.json";
type Passkey = Parameters<typeof commitPasskey>[0]["passkey"];
type Request = Parameters<typeof commitPasskey>[0];

function gate() {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}

const toUrl = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

async function identity(userName: string) {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"],
  );
  const credential: Passkey = {
    id: toUrl(crypto.getRandomValues(new Uint8Array(32))),
    rpId: "example.test",
    rpName: "Synthetic RP",
    userHandle: toUrl(new TextEncoder().encode(userName)),
    userName,
    privateKey: toUrl(new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))),
    createdAt: 1_796_000_000_000,
  };
  return { credential, publicKey: pair.publicKey };
}
async function credential(userName = "user") { return (await identity(userName)).credential; }

function sessionKey() {
  const key = useSessionStore.getState().cryptoKey;
  if (!key) throw new Error("fixture requires an unlocked session");
  return key;
}

async function read(fileName: string, key: CryptoKey): Promise<KiyoVaultData> {
  const record = await db.files.get(fileName);
  if (!record) throw new Error("fixture file missing");
  const envelope: unknown = JSON.parse(record.fileData);
  if (!isEncryptedKiyoVaultData(envelope)) throw new Error("fixture lost encryption");
  return decryptData(envelope, key);
}

function memory() { return useAccountStore.getState().accounts; }
function owners(rows: Account[], id: string) {
  return rows.filter((a) => a.passkeys?.some((p) => p.id === id));
}
function includesExact(rows: Account[], key: Passkey) {
  return owners(rows, key.id).some((row) => row.passkeys?.some(
    (p) => p.id === key.id && p.privateKey === key.privateKey,
  ));
}
function req(passkey: Passkey, opts: Partial<Omit<Request, "passkey">> = {}): Request {
  return { fileName: FILE, cryptoKey: sessionKey(), passkey, isValid: () => true,
    deliver: async () => true, ...opts };
}
async function openSeed() {
  await createDataFile(FILE, PIN);
  const owner = createTestAccount({ id: 41, title: "기존 일반 계정", domain: "example.test" });
  const other = createTestAccount({ id: 17, title: "보존할 계정", domain: "unrelated.test" });
  useAccountStore.getState().init([owner, other]);
  await saveStoresToFile();
  return { key: sessionKey(), owner, other };
}
function regularAdd(title = "새 일반 계정") {
  return useAccountStore.getState().addAccount(createTestAccount({ title, domain: "other.test" }));
}
function pauseFirstWrite() {
  const entered = gate();
  const release = gate();
  const write = fileTable.upsertFileRecord.bind(fileTable);
  vi.spyOn(fileTable, "upsertFileRecord").mockImplementationOnce(async (...args) => {
    entered.open();
    await release.promise;
    return write(...args);
  });
  return { entered: entered.promise, release: release.open };
}
function observed(result: Promise<unknown>) {
  return result.then(() => "saved" as const, () => "rejected" as const);
}

beforeEach(async () => {
  await db.open();
  await db.files.clear();
  clearBackupKeyCache();
  secrets.clear();
  useAccountStore.setState({ accounts: [] });
  useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
  useSettingsStore.setState({ autoBackupEnabled: false, autoBackupUri: null, autoBackupNotice: null });
  useAutoBackupStatusStore.setState({ status: "idle", error: null });
  useUnsavedChangesStore.getState().reset();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.files.clear();
  clearBackupKeyCache();
});

describe("018 확인된 패스키 쓰기", () => {
  it("전달 때 실제 커밋된 파일을 다시 복호화할 수 있고, 기존 계정·필드에 정확히 한 번 붙는다", async () => {
    const { key, owner, other } = await openSeed();
    const passkey = await credential();
    const deliver = vi.fn(async () => {
      const disk = (await read(FILE, key)).accounts;
      expect(includesExact(disk, passkey)).toBe(true);
      expect(includesExact(memory(), passkey)).toBe(true);
      return true;
    });
    await commitPasskey(req(passkey, { deliver }));
    expect(deliver).toHaveBeenCalledTimes(1);
    for (const rows of [memory(), (await read(FILE, key)).accounts]) {
      expect(owners(rows, passkey.id).map((a) => a.id)).toEqual([owner.id]);
      expect(rows.find((a) => a.id === owner.id)?.fields).toEqual(owner.fields);
      expect(JSON.stringify(rows.find((a) => a.id === other.id)) === JSON.stringify(other)).toBe(true);
    }
    expect((await db.files.get(FILE))?.fileData.includes(passkey.privateKey)).toBe(false);
  });

  it("오래된 편집 폼으로 저장해도 등록된 키를 지우거나 삭제된 키를 되살리지 않는다", async () => {
    const { key, owner } = await openSeed();
    const stale = structuredClone(owner);
    const first = await credential();
    const second = await credential();
    await commitPasskey(req(first));
    await commitPasskey(req(second));
    await useAccountStore.getState().updateAccount({ ...stale, title: "새 제목" });
    const afterEdit = structuredClone(memory().find((a) => a.id === owner.id)!);
    await removePasskey(FILE, owner.id, first.id);
    await useAccountStore.getState().updateAccount({ ...afterEdit, favorite: true });
    for (const rows of [memory(), (await read(FILE, key)).accounts]) {
      expect(owners(rows, first.id).length).toBe(0);
      expect(includesExact(rows, second)).toBe(true);
      expect(rows.find((a) => a.id === owner.id)?.title).toBe("새 제목");
      expect(rows.find((a) => a.id === owner.id)?.favorite).toBe(true);
    }
  });

  it.each(["write", "id", "privateKey", "expired", "late-false", "late-throw"] as const)(
    "쓰기/재확인/늦은 거절 %s: 기존 패스키와 일반 계정은 유지되고 실패한 후보는 다음 저장에도 없다",
    async (kind) => {
      const { key, owner, other } = await openSeed();
      const previous = await credential();
      await commitPasskey(req(previous));
      const candidate = await credential("no-match");
      const alternate = await credential("no-match");
      const salt = useSessionStore.getState().salt!;
      let valid = true;
      let injected = false;
      if (kind === "write") {
        vi.spyOn(db.files, "put").mockRejectedValueOnce(new DOMException("synthetic full", "QuotaExceededError"));
      } else if (kind === "id" || kind === "privateKey" || kind === "expired") {
        const write = fileTable.upsertFileRecord.bind(fileTable);
        vi.spyOn(fileTable, "upsertFileRecord").mockImplementationOnce(async (name, payload) => {
          await write(name, payload);
          const snapshot = await read(name, key);
          const target = owners(snapshot.accounts, candidate.id)[0]?.passkeys?.find((p) => p.id === candidate.id);
          if (!target) throw new Error("expected a committed fixture candidate");
          if (kind === "expired") valid = false;
          else {
            target[kind] = alternate[kind];
            await write(name, await encryptData(snapshot, key, salt));
          }
          injected = true;
        });
      }
      const deliver = vi.fn(async () => {
        if (kind === "late-throw") throw new Error("synthetic closed relay");
        return kind !== "late-false";
      });
      await expect(commitPasskey(req(candidate, { isValid: () => valid, deliver }))).rejects.toThrow();
      if (kind === "id" || kind === "privateKey" || kind === "expired") expect(injected).toBe(true);
      expect(deliver).toHaveBeenCalledTimes(kind.startsWith("late-") ? 1 : 0);
      async function verify() {
        for (const rows of [memory(), (await read(FILE, key)).accounts]) {
          expect(rows.filter((a) => a.title === candidate.rpName).length).toBe(0);
          expect(owners(rows, candidate.id).length).toBe(0);
          expect(owners(rows, alternate.id).length).toBe(0);
          expect(includesExact(rows, previous)).toBe(true);
          expect(owners(rows, previous.id).map((a) => a.id)).toEqual([owner.id]);
          expect(JSON.stringify(rows.find((a) => a.id === other.id)) === JSON.stringify(other)).toBe(true);
        }
      }
      await verify();
      await regularAdd();
      await verify();
      expect((await read(FILE, key)).accounts.some((a) => a.title === "새 일반 계정")).toBe(true);
    },
  );

  it("응답 거절 후 되돌리기 쓰기도 실패하면 안내하고, 다음 저장에서 디스크 잔여 후보까지 제거한다", async () => {
    const { key } = await openSeed();
    const candidate = await credential("new-user");
    const request = req(candidate, { deliver: async () => {
      vi.spyOn(db.files, "put").mockRejectedValueOnce(new DOMException("synthetic full", "QuotaExceededError"));
      return false;
    } });
    await expect(commitPasskey(request)).rejects.toThrow();
    expect(owners(memory(), candidate.id).length).toBe(0);
    expect(useUnsavedChangesStore.getState().saveFailed).toBe(true);
    await regularAdd("정상 재저장");
    expect(owners((await read(FILE, key)).accounts, candidate.id).length).toBe(0);
    expect(useUnsavedChangesStore.getState().saveFailed).toBe(false);
  });


  it.each(["missing", "plaintext"] as const)("열린 메모리 세션과 실제 파일이 다르면 거절한다: %s", async (kind) => {
    const { key } = await openSeed();
    const before = await read(FILE, key);
    const originalIds = before.accounts.map((a) => a.id);
    const candidate = await credential();
    const deliver = vi.fn(async () => true);
    if (kind === "missing") await db.files.delete(FILE);
    else await fileTable.upsertFileRecord(FILE, before);
    await expect(commitPasskey(req(candidate, { deliver }))).rejects.toThrow();
    expect(deliver).not.toHaveBeenCalled();
    expect(memory().map((a) => a.id)).toEqual(originalIds);
    expect(owners(memory(), candidate.id).length).toBe(0);
    const record = await db.files.get(FILE);
    if (kind === "missing") expect(record).toBeUndefined();
    else {
      expect(record?.encrypted).toBe(false);
      expect(record?.fileData === JSON.stringify(before)).toBe(true);
    }
  });

  it("다른 파일로 갔다가 같은 파일을 다시 열어도 이전 A 세션의 요청을 되살리지 않는다", async () => {
    await createDataFile(OTHER, PIN);
    const { key } = await openSeed();
    const candidate = await credential();
    const deliver = vi.fn(async () => true);
    const old = req(candidate, { deliver });
    await unlockVault(OTHER, PIN);
    await unlockVault(FILE, PIN);
    await expect(commitPasskey(old)).rejects.toThrow();
    expect(deliver).not.toHaveBeenCalled();
    expect(owners((await read(FILE, key)).accounts, candidate.id).length).toBe(0);
    expect(owners(memory(), candidate.id).length).toBe(0);
  });

  it("잠긴 볼트, 사라진 활성 파일, PIN 없는 평문, 같은 이름으로 다시 연 세션은 응답하지 않는다", async () => {
    const { key } = await openSeed();
    const candidate = await credential();
    const deliver = vi.fn(async () => true);
    const old = req(candidate, { deliver });
    await lockVault();
    await expect(commitPasskey(old)).rejects.toThrow();
    await unlockVault(FILE, PIN);
    await expect(commitPasskey(old)).rejects.toThrow();
    await closeDataFile();
    await expect(commitPasskey(old)).rejects.toThrow();
    await createDataFile(OTHER);
    await expect(commitPasskey({ ...old, fileName: OTHER })).rejects.toThrow();
    expect(deliver).not.toHaveBeenCalled();
    expect(owners((await read(FILE, key)).accounts, candidate.id).length).toBe(0);
    expect((await db.files.get(OTHER))?.encrypted).toBe(false);
    expect((await db.files.get(OTHER))?.fileData.includes(candidate.privateKey)).toBe(false);
  });
});

describe("018 패스키 계정 식별 보존", () => {
  it.each([
    ["fixture-id", "fixture-id@naver.com"],
    ["fixture-id@naver.com", "fixture-id"],
  ])("네이버 별칭 %s → %s는 암호화 볼트에서 같은 계정에만 저장한다", async (saved, incoming) => {
    const { key, owner, other } = await openSeed();
    const original = { ...owner, domain: "naver.com", fields: owner.fields.map((field, i) =>
      i === 0 ? { ...field, value: saved } : field) };
    await useAccountStore.getState().updateAccount(original);
    const candidate = { ...await credential(incoming), rpId: "nid.naver.com" };
    const deliver = vi.fn(async () => true);
    await commitPasskey(req(candidate, { deliver }));
    expect(deliver).toHaveBeenCalledTimes(1);
    for (const rows of [memory(), (await read(FILE, key)).accounts]) {
      expect(rows.length).toBe(2);
      expect(owners(rows, candidate.id).map((a) => a.id)).toEqual([owner.id]);
      expect(rows.find((a) => a.id === owner.id)?.fields).toEqual(original.fields);
      expect(rows.find((a) => a.id === other.id)).toEqual(other);
    }
  });

  it("이름 변경 후 동일 RP의 기존 handle은 원래 계정과 이전 키를 보존한다", async () => {
    const { key, owner } = await openSeed();
    const first = await credential();
    await commitPasskey(req(first));
    const second = { ...await credential("renamed"), userHandle: first.userHandle };
    await commitPasskey(req(second));
    for (const rows of [memory(), (await read(FILE, key)).accounts]) {
      expect(rows.length).toBe(2);
      expect(owners(rows, first.id).map((a) => a.id)).toEqual([owner.id]);
      expect(owners(rows, second.id).map((a) => a.id)).toEqual([owner.id]);
      expect(rows.find((a) => a.id === owner.id)?.fields).toEqual(owner.fields);
      expect(rows.find((a) => a.id === owner.id)?.passkeys).toEqual([first, second]);
    }
  });

  it("저장 후보가 쓰는 도중 다른 계정의 별칭과 충돌하면 성공 전달 없이 롤백한다", async () => {
    const { key, owner, other } = await openSeed();
    const current = { ...owner, domain: "naver.com", fields: owner.fields.map((f, i) => i === 0 ? { ...f, value: "fixture-id" } : f) };
    await useAccountStore.getState().updateAccount(current);
    const candidate = { ...await credential("fixture-id@naver.com"), rpId: "naver.com" };
    const deliver = vi.fn(async () => true);
    const barrier = pauseFirstWrite();
    const registration = observed(commitPasskey(req(candidate, { deliver })));
    await barrier.entered;
    const edit = observed(useAccountStore.getState().updateAccount({
      ...other, domain: "naver.com", fields: other.fields.map((f, i) => i === 0 ? { ...f, value: "fixture-id@naver.com" } : f),
    }));
    barrier.release();
    expect(await Promise.all([registration, edit])).toEqual(["rejected", "saved"]);
    expect(deliver).not.toHaveBeenCalled();
    for (const rows of [memory(), (await read(FILE, key)).accounts]) {
      expect(rows.length).toBe(2);
      expect(owners(rows, candidate.id)).toEqual([]);
      expect(rows.find((a) => a.id === owner.id)?.fields).toEqual(current.fields);
      expect(rows.find((a) => a.id === other.id)?.fields[0].value).toBe("fixture-id@naver.com");
    }
  });

  it("새 계정 예약 후 유일한 후보가 생기면 중복 계정을 만들지 않고 롤백한다", async () => {
    const { key, other } = await openSeed();
    const candidate = { ...await credential("fixture-id@naver.com"), rpId: "naver.com" };
    const deliver = vi.fn(async () => true);
    const barrier = pauseFirstWrite();
    const registration = observed(commitPasskey(req(candidate, { deliver })));
    await barrier.entered;
    const edit = observed(useAccountStore.getState().updateAccount({
      ...other, domain: "naver.com", fields: other.fields.map((f, i) => i === 0 ? { ...f, value: "fixture-id" } : f),
    }));
    barrier.release();
    expect(await Promise.all([registration, edit])).toEqual(["rejected", "saved"]);
    expect(deliver).not.toHaveBeenCalled();
    for (const rows of [memory(), (await read(FILE, key)).accounts]) {
      expect(rows.length).toBe(2);
      expect(owners(rows, candidate.id)).toEqual([]);
      expect(rows.find((a) => a.id === other.id)?.fields[0].value).toBe("fixture-id");
    }
  });
});

describe("018 파일 쓰기 순서와 세션 전환", () => {
  it.each(["ordinary-first", "candidate-first"] as const)(
    "겹친 저장(%s): 새 일반 계정과 새 패스키 계정이 서로 다른 ID와 소유자를 유지한다",
    async (order) => {
      const { key, owner, other } = await openSeed();
      const candidate = await credential("brand-new");
      const request = req(candidate);
      const firstWrite = pauseFirstWrite();
      const first = order === "ordinary-first" ? observed(regularAdd()) : observed(commitPasskey(request));
      let unpublished = true;
      await firstWrite.entered;
      if (order === "candidate-first") unpublished = owners(memory(), candidate.id).length === 0;
      const second = order === "ordinary-first" ? observed(commitPasskey(request)) : observed(regularAdd());
      firstWrite.release();
      expect(await Promise.all([first, second])).toEqual(["saved", "saved"]);
      expect(unpublished).toBe(true);
      for (const rows of [memory(), (await read(FILE, key)).accounts]) {
        const ordinary = rows.find((a) => a.title === "새 일반 계정");
        expect(ordinary).toBeDefined();
        expect(ordinary?.passkeys?.length ?? 0).toBe(0);
        const matched = owners(rows, candidate.id);
        expect(matched.length).toBe(1);
        expect(matched[0].title).toBe(candidate.rpName);
        expect(includesExact(rows, candidate)).toBe(true);
        expect(new Set(rows.map((a) => a.id)).size).toBe(4);
        expect(rows.length).toBe(4);
        expect(JSON.stringify(rows.find((a) => a.id === owner.id)) === JSON.stringify(owner)).toBe(true);
        expect(JSON.stringify(rows.find((a) => a.id === other.id)) === JSON.stringify(other)).toBe(true);
      }
    },
  );

  it("늦은 전달 거절 중 이뤄진 기존 계정 편집은 되돌리지 않는다", async () => {
    const { key, owner } = await openSeed();
    const candidate = await credential("new-user");
    const waiting = gate();
    const done = gate();
    const registering = observed(commitPasskey(req(candidate, { deliver: async () => {
      waiting.open(); await done.promise; return false;
    } })));
    await waiting.promise;
    const editing = observed(useAccountStore.getState().updateAccount({ ...owner, title: "동시 편집" }));
    done.open();
    expect(await Promise.all([registering, editing])).toEqual(["rejected", "saved"]);
    for (const rows of [memory(), (await read(FILE, key)).accounts]) {
      expect(rows.find((a) => a.id === owner.id)?.title).toBe("동시 편집");
      expect(rows.length).toBe(2);
      expect(owners(rows, candidate.id).length).toBe(0);
    }
  });


  it.each(["site", "username", "replaced"] as const)(
    "후보를 쓰는 중 대상 계정의 %s가 바뀌면 나중에 그 계정으로 키를 넘기지 않는다",
    async (kind) => {
      const { key, owner, other } = await openSeed();
      const candidate = await credential();
      const deliver = vi.fn(async () => true);
      const barrier = pauseFirstWrite();
      const registering = observed(commitPasskey(req(candidate, { deliver })));
      await barrier.entered;
      const changed = { ...owner, ...(kind === "site"
        ? { domain: "changed.test" }
        : kind === "username"
          ? { fields: owner.fields.map((field, i) => i === 0 ? { ...field, value: "different-user" } : field) }
          : { createdAt: owner.createdAt + 1 }) };
      const edit = observed(useAccountStore.getState().updateAccount(changed));
      barrier.release();
      expect(await Promise.all([registering, edit])).toEqual(["rejected", "saved"]);
      expect(deliver).not.toHaveBeenCalled();
      for (const rows of [memory(), (await read(FILE, key)).accounts]) {
        expect(owners(rows, candidate.id).length).toBe(0);
        expect(rows.length).toBe(2);
        const current = rows.find((a) => a.id === owner.id);
        expect(current?.domain).toBe(changed.domain);
        expect(current?.createdAt).toBe(changed.createdAt);
        expect(JSON.stringify(current?.fields) === JSON.stringify(changed.fields)).toBe(true);
        expect(JSON.stringify(rows.find((a) => a.id === other.id)) === JSON.stringify(other)).toBe(true);
      }
    },
  );
  it.each(["lock", "switch"] as const)("후보를 쓰는 중 %s 요청이 오면 성공 통보하지 않고 원래 파일을 복구한다", async (kind) => {
    await createDataFile(OTHER, PIN);
    const { key } = await openSeed();
    const candidate = await credential("brand-new");
    const deliver = vi.fn(async () => true);
    const barrier = pauseFirstWrite();
    const committing = observed(commitPasskey(req(candidate, { deliver })));
    await barrier.entered;
    const change = observed(kind === "lock" ? lockVault() : unlockVault(OTHER, PIN));
    barrier.release();
    expect(await Promise.all([committing, change])).toEqual(["rejected", "saved"]);
    expect(deliver).not.toHaveBeenCalled();
    expect(owners((await read(FILE, key)).accounts, candidate.id).length).toBe(0);
    if (kind === "switch") {
      expect(useSessionStore.getState().activeFileName).toBe(OTHER);
      expect(owners((await read(OTHER, sessionKey())).accounts, candidate.id).length).toBe(0);
    } else {
      expect(useSessionStore.getState().cryptoKey).toBeNull();
    }
  });


  it("암호화된 다른 볼트의 잠금 해제를 기다리는 동안 일반 저장이 기존 파일을 덮어쓰지 않는다", async () => {
    await createDataFile(OTHER, PIN);
    const expected = createTestAccount({ id: 72, title: "잠긴 볼트 원래 계정", domain: "locked.test" });
    useAccountStore.getState().init([expected]);
    await saveStoresToFile();
    const lockedKey = sessionKey();
    const original = await db.files.get(OTHER);
    await openSeed();
    const activeBefore = await db.files.get(FILE);
    await setupVaultSession({ fileName: OTHER });
    expect(useSessionStore.getState().activeFileName).toBe(OTHER);
    expect(useSessionStore.getState().initialized).toBe(false);
    expect(useSessionStore.getState().cryptoKey).toBeNull();
    await expect(saveStoresToFile()).rejects.toThrow("VAULT_NOT_READY");
    const lockedAfter = await db.files.get(OTHER);
    expect(lockedAfter?.encrypted).toBe(true);
    expect(JSON.stringify(lockedAfter) === JSON.stringify(original)).toBe(true);
    expect(JSON.stringify(await db.files.get(FILE)) === JSON.stringify(activeBefore)).toBe(true);
    const decoded = await read(OTHER, lockedKey);
    expect(decoded.accounts.map((a) => a.id)).toEqual([72]);
    expect(decoded.accounts[0].title).toBe(expected.title);
  });
  it.each(["pin", "rename", "create", "import", "delete"] as const)(
    "일반 저장 도중 %s 처리: 같은 쓰기 줄을 사용하고, 재진입 교착·유실·옛 파일 재생성이 없다",
    async (kind) => {
      const { key } = await openSeed();
      const seed = (await read(FILE, key));
      const barrier = pauseFirstWrite();
      const first = observed(regularAdd("선행 저장"));
      await barrier.entered;
      const ops = {
        pin: () => changePin(FILE, "8256"),
        rename: () => renameVault("renamed-synthetic"),
        create: () => createDataFile(OTHER, PIN),
        import: () => openImportedDataFile(JSON.stringify({ ...seed, fileName: OTHER }), "", OTHER),
        delete: () => deleteVault(FILE),
      };
      const next = observed(ops[kind]());
      const pendingFile = await db.files.get(FILE);
      const pendingName = useSessionStore.getState().activeFileName;
      barrier.release();
      expect(await Promise.all([first, next])).toEqual(["saved", "saved"]);
      expect(pendingFile?.id).toBe(FILE);
      expect(pendingName).toBe(FILE);
      if (kind === "delete") {
        expect(await db.files.get(FILE)).toBeUndefined();
        return;
      }
      if (kind === "rename") expect(await db.files.get(FILE)).toBeUndefined();
      const rows = kind === "pin"
        ? (await unlockVault(FILE, "8256"))!.accounts
        : (await read(kind === "rename" ? "renamed-synthetic.json" : FILE, key)).accounts;
      expect(rows.filter((a) => a.title === "선행 저장").length).toBe(1);
      if (kind === "create" || kind === "import") {
        expect(useSessionStore.getState().activeFileName).toBe(OTHER);
        expect(memory().some((a) => a.title === "선행 저장")).toBe(false);
        expect((await db.files.get(OTHER))?.id).toBe(OTHER);
      }
    },
  );
});

describe("018 자동백업과 확인 응답", () => {
  async function enableBackup() {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    useSettingsStore.setState({ autoBackupEnabled: true, autoBackupUri: "content://synthetic-fixture" });
    await setBackupPassword(FILE, PIN, "synthetic-test-backup");
  }

  it("일반 저장은 자기 백업을 기다리지만, 그 백업 중에도 패스키를 확인하고 응답한다", async () => {
    const { key } = await openSeed();
    const candidate = await credential();
    await enableBackup();
    const started = gate();
    const release = gate();
    const backup = vi.spyOn(externalFile, "writeBackupToUri")
      .mockResolvedValue({ success: true })
      .mockImplementationOnce(async () => { started.open(); await release.promise; return { success: true }; });
    let ordinaryFinished = false;
    const ordinary = observed(regularAdd()).then((result) => { ordinaryFinished = true; return result; });
    await started.promise;
    let response: string | null = null;
    const registering = observed(commitPasskey(req(candidate))).then((result) => { response = result; return result; });
    try {
      await vi.waitFor(() => expect(response).toBe("saved"), { timeout: 2000, interval: 10 });
      expect(ordinaryFinished).toBe(false);
      expect(includesExact((await read(FILE, key)).accounts, candidate)).toBe(true);
    } finally {
      release.open();
      await Promise.all([ordinary, registering]);
    }
    await vi.waitFor(() => expect(backup).toHaveBeenCalledTimes(2));
  });

  it("실제 암호화 자동백업을 새 볼트에 가져오면 복원된 키의 서명을 이전 공개키로 검증할 수 있다", async () => {
    await openSeed();
    const { credential: created, publicKey } = await identity("restored-user");
    await enableBackup();
    const backup = vi.spyOn(externalFile, "writeBackupToUri").mockResolvedValue({ success: true });
    await commitPasskey(req(created));
    await vi.waitFor(() => expect(backup).toHaveBeenCalledTimes(1));
    const file = JSON.stringify(backup.mock.calls[0][1]);
    expect(file.includes(created.privateKey)).toBe(false);
    useSettingsStore.setState({ autoBackupEnabled: false, autoBackupUri: null });
    await closeDataFile();
    await deleteVault(FILE);
    expect(await db.files.get(FILE)).toBeUndefined();
    const imported = await openImportedDataFile(file, PIN, OTHER, "synthetic-test-backup");
    const copied = (await read(imported.fileName, sessionKey())).accounts.flatMap((a) => a.passkeys ?? []);
    const restored = copied.find((p) => p.id === created.id);
    if (!restored) throw new Error("restored synthetic credential missing");
    const bytes = Uint8Array.from(atob(restored.privateKey.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const signingKey = await crypto.subtle.importKey("pkcs8", bytes, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const algorithm = { name: "ECDSA", hash: "SHA-256" };
    const sig = await crypto.subtle.sign(algorithm, signingKey, challenge);
    expect(await crypto.subtle.verify(algorithm, publicKey, sig, challenge)).toBe(true);
  });

  it("후속 SAF 백업 실패는 보고하지만 확정된 등록을 취소하거나 다시 전달하지 않는다", async () => {
    const { key } = await openSeed();
    const candidate = await credential();
    await enableBackup();
    const started = gate();
    const release = gate();
    vi.spyOn(externalFile, "writeBackupToUri").mockImplementationOnce(async () => {
      started.open(); await release.promise; return { success: false, errorCode: "NO_SPACE" };
    });
    const deliver = vi.fn(async () => true);
    let registered: string | undefined;
    const result = observed(commitPasskey(req(candidate, { deliver }))).then((r) => { registered = r; });
    await started.promise;
    try {
      await vi.waitFor(() => expect(registered).toBe("saved"), { timeout: 2000, interval: 10 });
      expect(deliver).toHaveBeenCalledTimes(1);
    } finally {
      release.open();
      await result;
    }
    await vi.waitFor(() => expect(useAutoBackupStatusStore.getState().status).toBe("noSpace"));
    expect(includesExact(memory(), candidate)).toBe(true);
    expect(includesExact((await read(FILE, key)).accounts, candidate)).toBe(true);
  });
});

describe("018 수동 내보내기와 확인 응답", () => {
  it.each([false, true])("중계 화면 응답이 %s일 때까지 기다려 확정된 패스키만 암호화 내보내기에 포함한다", async (accepted) => {
    const { key } = await openSeed();
    const previous = await credential();
    await commitPasskey(req(previous));
    const candidate = await credential("new-user");
    const waiting = gate();
    const finished = gate();
    const registering = observed(commitPasskey(req(candidate, { deliver: async () => {
      waiting.open();
      await finished.promise;
      return accepted;
    } })));
    const exportFile = vi.spyOn(externalFile, "exportBackupFile").mockResolvedValue({ success: true });
    const password = "synthetic-export-pw";
    await waiting.promise;
    expect(includesExact(memory(), candidate)).toBe(true);
    const exporting = backupDataFile(FILE, password);
    const outcome = exporting.then((data) => data, () => null);
    await db.files.get(FILE);
    finished.open();
    const [registration, exported] = await Promise.all([registering, outcome]);
    expect(registration).toBe(accepted ? "saved" : "rejected");
    if (!exported) throw new Error("synthetic export did not complete");
    expect(exportFile).toHaveBeenCalledTimes(1);
    const payload = exportFile.mock.calls[0][1];
    if (!isEncryptedKiyoExportData(payload)) throw new Error("synthetic export lost encryption");
    expect(JSON.stringify(payload).includes(candidate.privateKey)).toBe(false);
    const decrypted = await decryptExportData(payload, password);
    for (const rows of [memory(), (await read(FILE, key)).accounts, exported.accounts, decrypted.accounts]) {
      expect(includesExact(rows, previous)).toBe(true);
      expect(includesExact(rows, candidate)).toBe(accepted);
      expect(owners(rows, candidate.id).length).toBe(accepted ? 1 : 0);
    }
  });
});
