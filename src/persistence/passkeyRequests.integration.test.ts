import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { decryptData, exportKey, isEncryptedKiyoVaultData } from "@/crypto/encryption";
import { toBase64, toBase64Url } from "@/crypto/crypto.utils";
import type { PasskeyIndex, PasskeyRequest, PasskeyOutcome, PasskeyResult } from "@/plugins/kiyopasskey";
import {
  changePin, closeDataFile, createDataFile, lockVault, setupVaultSession, unlockVault, unlockVaultWithBiometric,
} from "@/persistence/vaultPersistence";
import { startPasskeyRequests } from "@/persistence/passkeyRequests";
import { vaultEpoch } from "@/persistence/vaultWriteQueue";
import { useAccountStore } from "@/store/accountStore";
import { useSettingsStore } from "@/store/settingsStore";
import { usePasskeySyncStore } from "@/store/passkeySyncStore";
import { useSessionStore } from "@/store/sessionStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { createTestAccount } from "@/test/fixtures/accountFixtures";

const bridge = vi.hoisted(() => {
  const state: {
    pending: PasskeyRequest | null;
    listener: (() => void) | null;
    resume: ((event: { isActive: boolean }) => void) | null;
    published: PasskeyIndex | null;
    outcomes: Map<string, PasskeyOutcome>;
  } = { pending: null, listener: null, resume: null, published: null, outcomes: new Map() };
  const terminal = (id: string, epoch?: string): PasskeyResult => {
    const accepted = state.pending?.id === id && (epoch === undefined || state.pending.epoch === epoch);
    if (accepted) {
      state.outcomes.set(id, epoch === undefined ? "rejected" : "completed");
      state.pending = null;
      state.listener?.();
    }
    const outcome = state.outcomes.get(id) ?? (state.pending?.id === id ? "pending" : "unknown");
    return { accepted: accepted || (epoch === undefined && outcome === "rejected"), outcome };
  };
  const api = {
    getStatus: vi.fn(async () => ({ supported: true, enabled: true })),
    getPendingRequest: vi.fn(async () => ({ request: state.pending })),
    getRequestOutcome: vi.fn(async ({ id }: { id: string }): Promise<{ outcome: PasskeyOutcome }> => ({ outcome: state.pending?.id === id ? "pending" : state.outcomes.get(id) ?? "unknown" })),
    publishVaultState: vi.fn(async (snapshot: PasskeyIndex) => {
      state.published = snapshot;
      if (state.pending?.epoch === null) state.pending = { ...state.pending, epoch: snapshot.epoch };
      return { accepted: true };
    }),
    completeCreate: vi.fn(async (payload: { id: string; epoch: string; credentialId: string; publicX: string; publicY: string }) => terminal(payload.id, payload.epoch)),
    completeGet: vi.fn(async (payload: { id: string; epoch: string; userHandle: string; signature: string }) => terminal(payload.id, payload.epoch)),
    completeUnlock: vi.fn(async (payload: { id: string; epoch: string }) => terminal(payload.id, payload.epoch)),
    failRequest: vi.fn(async ({ id }: { id: string; code: string }) => terminal(id)),
    cancelRequest: vi.fn(async ({ id }: { id: string }) => terminal(id)),
    addListener: vi.fn(async (_event: string, listener: () => void) => {
      state.listener = listener;
      return { remove: async () => { state.listener = null; } };
    }),
  };
  return { state, api, terminal };
});
vi.mock("@/plugins/kiyopasskey", () => ({ KiyoPasskey: bridge.api }));
vi.mock("@capacitor/app", () => ({
  App: {
    addListener: async (_event: string, listener: (event: { isActive: boolean }) => void) => {
      bridge.state.resume = listener;
      return { remove: async () => { bridge.state.resume = null; } };
    },
  },
}));
vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    get: async () => ({ value: null }),
    remove: async () => {},
    removeByPrefix: async () => {},
  },
}));

const FILE = "request-test.json";
const OTHER = "request-other.json";
const PIN = "7319";
const callbacks = { progress: vi.fn(), notice: vi.fn(), needsAuth: vi.fn() };
let worker: ReturnType<typeof startPasskeyRequests> | null = null;
function start() { worker = startPasskeyRequests(callbacks); }
function gate() {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}
const create = (id: string, patch: Partial<Extract<PasskeyRequest, { kind: "create" }>> = {}): PasskeyRequest => ({
  id, epoch: bridge.state.published?.epoch ?? null, rpId: "example.test", remainingMs: 10_000,
  kind: "create", rpName: "Synthetic site", userName: "test-user", userHandle: "dGVzdA", excludedIds: [], ...patch,
});
function send(request: PasskeyRequest) {
  bridge.state.pending = request;
  bridge.state.listener?.();
}
function passkeys() { return useAccountStore.getState().accounts.flatMap((a) => a.passkeys ?? []); }
async function decoded() {
  const key = useSessionStore.getState().cryptoKey;
  const r = await db.files.get(FILE);
  if (!key || !r) throw new Error("invalid fixture");
  const data: unknown = JSON.parse(r.fileData);
  if (!isEncryptedKiyoVaultData(data)) throw new Error("unexpected fixture format");
  return decryptData(data, key);
}
async function seed(file = FILE) {
  await createDataFile(file, PIN);
  const owner = createTestAccount({
    title: file, domain: "example.test",
    fields: createTestAccount().fields.map((field, i) => i === 0 ? { ...field, value: "test-user" } : field),
  });
  await useAccountStore.getState().addAccount(owner);
}
async function ready() {
  await vi.waitFor(() => expect(bridge.state.published?.state).toBe("ready"));
}
async function finished() {
  await vi.waitFor(() => expect(callbacks.progress.mock.calls.at(-1)?.[0]).toBeNull());
}
async function registered() {
  send(create("registration"));
  await vi.waitFor(() => expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1));
  await finished();
  expect(passkeys().length).toBe(1);
  return passkeys()[0];
}

beforeEach(async () => {
  await db.open();
  await db.files.clear();
  useAccountStore.setState({ accounts: [] });
  useSessionStore.setState({ activeFileName: null, initialized: false, cryptoKey: null, salt: null });
  useSettingsStore.setState({ autoBackupEnabled: false, autoBackupUri: null, passkeyDisabledFiles: [], autofillEnabledFiles: [] });
  useUnsavedChangesStore.getState().reset();
  bridge.state.pending = null;
  bridge.state.listener = null;
  bridge.state.resume = null;
  bridge.state.published = null;
  bridge.state.outcomes.clear();
  vi.clearAllMocks();
  vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
  bridge.api.getStatus.mockResolvedValue({ supported: true, enabled: true });
});
afterEach(async () => {
  worker?.stop();
  worker = null;
  await db.files.clear();
  vi.restoreAllMocks();
});

describe("018 배포용 패스키 브리지", () => {
  it("웹은 네이티브 상태를 읽지 않고 지원하지 않는 Android도 후보를 등록하지 않는다", async () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue("web");
    start();
    expect(bridge.api.getStatus).not.toHaveBeenCalled();
    worker?.stop();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    bridge.api.getStatus.mockResolvedValue({ supported: false, enabled: false });
    start();
    await vi.waitFor(() => expect(bridge.api.getStatus).toHaveBeenCalledTimes(1));
    await db.files.count();
    expect(bridge.api.publishVaultState).not.toHaveBeenCalled();
    expect(bridge.api.addListener).not.toHaveBeenCalled();
  });

  it("합성 Android 등록 요청의 네이버 이메일 별칭을 실제 볼트의 기존 아이디 계정에 저장한다", async () => {
    await seed();
    const before = useAccountStore.getState().accounts;
    const original = before.find((row) => row.title === FILE)!;
    const naver = { ...original, domain: "naver.com", fields: original.fields.map((f, i) =>
      i === 0 ? { ...f, value: "fixture-id" } : f) };
    await useAccountStore.getState().updateAccount(naver);
    start();
    await ready();
    send(create("naver-alias", { rpId: "nid.naver.com", rpName: "NAVER fixture", userName: "fixture-id@naver.com" }));
    await vi.waitFor(() => expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1));
    await finished();
    for (const rows of [useAccountStore.getState().accounts, (await decoded()).accounts]) {
      expect(rows.length).toBe(before.length);
      const owner = rows.find((row) => row.id === original.id);
      expect(owner?.fields).toEqual(naver.fields);
      expect(owner?.passkeys?.[0]).toMatchObject({ rpId: "nid.naver.com", userName: "fixture-id@naver.com" });
      expect(rows.filter((row) => row.id !== original.id)).toEqual(before.filter((row) => row.id !== original.id));
    }
  });

  it("콜드 시작에서 먼저 볼트 실제 상태를 확인하고 등록하며 동시 이벤트·재개로 중복 생성하지 않는다", async () => {
    await seed();
    send(create("cold"));
    const original = bridge.api.completeCreate.getMockImplementation()!;
    bridge.api.completeCreate.mockImplementationOnce(async (payload) => {
      const stored = (await decoded()).accounts.flatMap((a) => a.passkeys ?? []);
      expect(stored.some((p) => p.id === payload.credentialId)).toBe(true);
      expect(Object.keys(payload).sort()).toEqual(["credentialId", "epoch", "id", "publicX", "publicY"]);
      bridge.state.listener?.();
      bridge.state.resume?.({ isActive: true });
      return original(payload);
    });
    start();
    await vi.waitFor(() => expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1));
    await finished();
    expect(passkeys().length).toBe(1);
    const secret = passkeys()[0].privateKey;
    expect(JSON.stringify(bridge.api.completeCreate.mock.calls).includes(secret)).toBe(false);
    expect(JSON.stringify(bridge.api.publishVaultState.mock.calls).includes(secret)).toBe(false);
    expect(callbacks.needsAuth).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(bridge.state.published?.entries.length).toBe(1));
    expect(Object.keys(bridge.state.published!.entries[0]).sort()).toEqual(["id", "rpId", "userName"]);
    expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1);
  });

  it("잠긴 볼트는 목록을 내주지 않고 PIN으로 열면 이전 CREATE 요청을 한 번 완료한다", async () => {
    await seed();
    await lockVault();
    send(create("locked"));
    start();
    await vi.waitFor(() => expect(callbacks.needsAuth).toHaveBeenCalledTimes(1));
    expect(bridge.state.published?.open).toBe(false);
    expect(bridge.state.published?.entries).toEqual([]);
    expect(bridge.api.completeCreate).not.toHaveBeenCalled();
    await unlockVault(FILE, PIN);
    await vi.waitFor(() => expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1));
    await finished();
    expect(passkeys().length).toBe(1);
    expect(callbacks.needsAuth).toHaveBeenCalledTimes(1);
  });

  it("잠금 해제 후 별도 GET은 정확한 RP·식별자만 사용해 공개키로 검증되는 서명을 보내고 파일에는 쓰지 않는다", async () => {
    await seed();
    start();
    await ready();
    const key = await registered();
    const registration = bridge.api.completeCreate.mock.calls[0][0];
    await lockVault();
    await vi.waitFor(() => expect(bridge.state.published?.open).toBe(false));
    expect(bridge.state.published?.entries).toEqual([]);
    send({ id: "unlock", kind: "unlock", rpId: key.rpId, epoch: bridge.state.published!.epoch, remainingMs: 10_000 });
    await vi.waitFor(() => expect(callbacks.needsAuth).toHaveBeenCalledTimes(1));
    await unlockVault(FILE, PIN);
    await vi.waitFor(() => expect(bridge.api.completeUnlock).toHaveBeenCalledTimes(1));
    await finished();
    const before = await db.files.get(FILE);
    const rpHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key.rpId));
    const base = new Uint8Array(69);
    base.set(new Uint8Array(rpHash)); base[32] = 0x0d; base.set(crypto.getRandomValues(new Uint8Array(32)), 37);
    send({
      id: "login", kind: "get", rpId: key.rpId, credentialId: key.id,
      signatureBase: toBase64Url(base), epoch: bridge.state.published!.epoch, remainingMs: 10_000,
    });
    await vi.waitFor(() => expect(bridge.api.completeGet).toHaveBeenCalledTimes(1));
    await finished();
    const output = bridge.api.completeGet.mock.calls[0][0];
    const sig = Uint8Array.from(atob(output.signature.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const raw = new Uint8Array(64);
    let offset = 2;
    for (let i = 0; i < 2; i++) {
      const length = sig[offset + 1];
      const scalar = sig.subarray(offset + 2, offset + 2 + length);
      const trimmed = scalar.length > 32 ? scalar.subarray(1) : scalar;
      raw.set(trimmed, (i + 1) * 32 - trimmed.length);
      offset += 2 + length;
    }
    const publicKey = await crypto.subtle.importKey("jwk", {
      kty: "EC", crv: "P-256", x: registration.publicX, y: registration.publicY,
    }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, raw, base)).toBe(true);
    expect(output.userHandle === key.userHandle).toBe(true);
    expect(JSON.stringify(await db.files.get(FILE)) === JSON.stringify(before)).toBe(true);
  });


  it("일반 저장 뒤에 잠금이 줄 서 있으면 그 다음에 도착한 GET은 잠금을 다시 푼 뒤에만 한 번 응답한다", async () => {
    await seed();
    start();
    await ready();
    const key = await registered();
    const entered = gate();
    const release = gate();
    const originalWrite = fileTable.upsertFileRecord.bind(fileTable);
    vi.spyOn(fileTable, "upsertFileRecord").mockImplementationOnce(async (...args) => {
      entered.open();
      await release.promise;
      return originalWrite(...args);
    });
    const ordinary = useAccountStore.getState().addAccount(createTestAccount({ title: "선행 일반 저장" }));
    await entered.promise;
    const locking = lockVault();
    const base = new Uint8Array(69);
    base.set(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key.rpId))));
    base[32] = 0x0d;
    send({
      id: "after-lock-enqueued", kind: "get", rpId: key.rpId, credentialId: key.id,
      signatureBase: toBase64Url(base), epoch: bridge.state.published!.epoch, remainingMs: 10_000,
    });
    try {
      await vi.waitFor(() => expect(callbacks.progress).toHaveBeenCalledWith("signing"));
      await db.files.get(FILE);
      expect(bridge.api.completeGet).not.toHaveBeenCalled();
    } finally {
      release.open();
      await Promise.all([ordinary, locking]);
    }
    await vi.waitFor(() => expect(callbacks.needsAuth).toHaveBeenCalled());
    expect(bridge.api.completeGet).not.toHaveBeenCalled();
    expect(useSessionStore.getState().cryptoKey).toBeNull();
    await unlockVault(FILE, PIN);
    await vi.waitFor(() => expect(bridge.api.completeGet).toHaveBeenCalledTimes(1));
    await finished();
    expect(bridge.api.failRequest).not.toHaveBeenCalled();
  });

  it("등록을 저장하는 중 자동 잠금이 걸리면 후보를 지우고 잠금을 푼 뒤 한 번만 등록한다", async () => {
    await seed();
    start();
    await ready();
    const entered = gate();
    const release = gate();
    const originalWrite = fileTable.upsertFileRecord.bind(fileTable);
    vi.spyOn(fileTable, "upsertFileRecord").mockImplementationOnce(async (...args) => {
      entered.open();
      await release.promise;
      return originalWrite(...args);
    });
    send(create("auto-locked"));
    await entered.promise;
    const locking = lockVault("auto");
    release.open();
    await locking;
    await vi.waitFor(() => expect(callbacks.needsAuth).toHaveBeenCalled());
    expect(callbacks.progress).toHaveBeenLastCalledWith("waiting");
    expect(bridge.api.completeCreate).not.toHaveBeenCalled();
    await unlockVault(FILE, PIN);
    await vi.waitFor(() => expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1));
    await finished();
    expect(bridge.api.failRequest).not.toHaveBeenCalled();
    expect(passkeys().map((p) => p.id)).toEqual([bridge.api.completeCreate.mock.calls[0][0].credentialId]);
    expect((await decoded()).accounts.flatMap((a) => a.passkeys ?? []).length).toBe(1);
  });

  it("자동 잠금으로 멈춘 요청은 취소하면 다시 이어지지 않는다", async () => {
    await seed();
    start();
    await ready();
    const entered = gate();
    const release = gate();
    const originalWrite = fileTable.upsertFileRecord.bind(fileTable);
    vi.spyOn(fileTable, "upsertFileRecord").mockImplementationOnce(async (...args) => {
      entered.open();
      await release.promise;
      return originalWrite(...args);
    });
    send(create("locked-then-cancelled"));
    await entered.promise;
    const locking = lockVault("auto");
    release.open();
    await locking;
    await vi.waitFor(() => expect(callbacks.needsAuth).toHaveBeenCalled());
    worker?.cancel();
    await finished();
    await unlockVault(FILE, PIN);
    await ready();
    expect(bridge.api.completeCreate).not.toHaveBeenCalled();
    expect((await decoded()).accounts.flatMap((a) => a.passkeys ?? []).length).toBe(0);
  });

  it("같은 사이트 excludeCredentials 중복, 다른 RP와 없는 ID의 GET은 거절하고 원래 키를 보존한다", async () => {
    await seed();
    start();
    await ready();
    const key = await registered();
    send(create("duplicate", { excludedIds: [key.id] }));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "duplicate", code: "duplicate" }));
    await finished();
    for (const [id, rpId, credentialId] of [
      ["wrong-rp", "other.test", key.id], ["wrong-id", key.rpId, "wrong"],
    ]) {
      send({ id, kind: "get", rpId, credentialId, signatureBase: "irrelevant", epoch: bridge.state.published!.epoch, remainingMs: 10_000 });
      await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id, code: "noCredential" }));
      await finished();
    }
    expect(passkeys().length).toBe(1);
    expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1);
    expect(bridge.api.completeGet).not.toHaveBeenCalled();
  });

  it("키가 있는 열린 볼트라도 스위치를 끄면 목록을 모두 지우고 요청을 거절한다", async () => {
    await seed();
    start();
    await ready();
    await registered();
    useSettingsStore.getState().setPasskeyEnabled(FILE, false);
    await vi.waitFor(() => expect(bridge.state.published?.state).toBe("off"));
    expect(bridge.state.published?.open).toBe(false);
    expect(bridge.state.published?.entries).toEqual([]);
    send(create("disabled"));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "disabled", code: "disabled" }));
    expect(passkeys().length).toBe(1);
    useSettingsStore.getState().setPasskeyEnabled(FILE, true);
    await vi.waitFor(() => expect(bridge.state.published?.entries.length).toBe(1));
  });

  it("꺼짐 전송이 실패하면 반영 완료로 보이지 않고 재시도 후 빈 목록을 확인한다", async () => {
    await seed();
    start();
    await ready();
    await registered();
    await vi.waitFor(() => expect(bridge.state.published?.entries).toHaveLength(1));
    bridge.api.publishVaultState.mockResolvedValueOnce({ accepted: false });
    useSettingsStore.getState().setPasskeyEnabled(FILE, false);
    await vi.waitFor(() => expect(usePasskeySyncStore.getState().phase).toBe("failed"));
    expect(bridge.state.published?.state).toBe("ready");
    expect(passkeys()).toHaveLength(1);
    usePasskeySyncStore.getState().retry();
    await vi.waitFor(() => expect(usePasskeySyncStore.getState().phase).toBe("synced"));
    expect(bridge.state.published).toMatchObject({ state: "off", open: false, entries: [] });
    expect(passkeys()).toHaveLength(1);
  });

  it("PIN 없는 볼트와 볼트가 없는 경우 후보를 내보내지 않는다", async () => {
    await createDataFile(FILE);
    start();
    await vi.waitFor(() => expect(bridge.state.published?.state).toBe("noPin"));
    send(create("plain"));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "plain", code: "noPin" }));
    await closeDataFile();
    await vi.waitFor(() => expect(bridge.state.published?.state).toBe("noVault"));
    expect(bridge.state.published?.entries).toEqual([]);
    send(create("no-vault"));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "no-vault", code: "noVault" }));
    expect(bridge.api.completeCreate).not.toHaveBeenCalled();
  });

  it.each(["cancel", "lock", "browser"] as const)("확정 전 %s 요청이 오면 후보는 공개 목록·Store·다음 파일 저장에 남지 않는다", async (kind) => {
    await seed();
    const waiting = gate();
    const release = gate();
    bridge.api.completeCreate.mockImplementationOnce(async (payload) => {
      waiting.open(); await release.promise; return bridge.terminal(payload.id, payload.epoch);
    });
    start();
    await ready();
    send(create("pending"));
    await waiting.promise;
    const candidate = passkeys()[0];
    expect(candidate).toBeDefined();
    bridge.state.listener?.();
    await vi.waitFor(() => expect(bridge.state.published?.entries.some((p) => p.id === candidate.id)).toBe(false));
    const locking = kind === "lock" ? lockVault() : null;
    if (kind === "cancel") worker?.cancel();
    if (kind === "browser") bridge.terminal("pending");
    await vi.waitFor(() => expect(bridge.state.pending).toBeNull());
    if (kind !== "browser") await finished();
    release.open();
    await finished();
    if (locking) {
      await locking;
      await unlockVault(FILE, PIN);
    }
    await useAccountStore.getState().addAccount(createTestAccount({ title: "정상 추가" }));
    expect(passkeys().length).toBe(0);
    expect((await decoded()).accounts.flatMap((a) => a.passkeys ?? []).length).toBe(0);
  });



  it("네이티브가 성공 응답을 인수한 뒤 잠금 요청이 오면 이전 인수 결과를 되돌리지 않는다", async () => {
    await seed();
    const accepted = gate();
    const release = gate();
    bridge.api.completeCreate.mockImplementationOnce(async (payload) => {
      const result = bridge.terminal(payload.id, payload.epoch);
      accepted.open();
      await release.promise;
      return result;
    });
    start();
    await ready();
    send(create("accepted-before-lock"));
    await accepted.promise;
    const locking = lockVault();
    release.open();
    await locking;
    await finished();
    await unlockVault(FILE, PIN);
    expect(passkeys().length).toBe(1);
    expect((await decoded()).accounts.flatMap((a) => a.passkeys ?? []).length).toBe(1);
    expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1);
    expect(callbacks.notice).not.toHaveBeenCalledWith("패스키 요청이 취소되었습니다.");
  });

  it.each(["completed", "rejected", "unknown"] as const)(
    "등록 전달 후 응답 통신이 끊긴 %s 상태는 네이티브 결과에 따라 확정 거절만 제거한다",
    async (outcome) => {
      await seed();
      start();
      await ready();
      bridge.api.completeCreate.mockImplementationOnce(async (payload) => {
        if (outcome === "unknown") {
          bridge.state.pending = null;
          bridge.state.outcomes.clear();
          bridge.state.listener?.();
        } else if (outcome === "completed") {
          bridge.terminal(payload.id, payload.epoch);
        } else {
          bridge.terminal(payload.id);
        }
        throw new Error("synthetic bridge ACK lost");
      });
      send(create("ack-lost"));
      await vi.waitFor(() => expect(bridge.api.getRequestOutcome).toHaveBeenCalledWith({ id: "ack-lost" }));
      await finished();
      const kept = outcome === "rejected" ? 0 : 1;
      expect(passkeys().length).toBe(kept);
      expect((await decoded()).accounts.flatMap((a) => a.passkeys ?? []).length).toBe(kept);
      expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1);
      await useAccountStore.getState().addAccount(createTestAccount({ title: "정상 다음 저장" }));
      expect((await decoded()).accounts.flatMap((a) => a.passkeys ?? []).length).toBe(kept);
      if (outcome === "unknown") {
        expect(callbacks.notice).toHaveBeenCalledWith("볼트에는 패스키가 저장되어 있지만 사이트 등록 여부를 확인하지 못했습니다.");
      }
    },
  );


  it.each(["sync", "UNIMPLEMENTED", "UNAVAILABLE"] as const)(
    "전달이 이뤄지지 않은 %s 오류는 이전 키를 보존하며 실패한 후보를 다음 저장에도 남기지 않는다",
    async (kind) => {
      await seed();
      start();
      await ready();
      const previous = await registered();
      bridge.api.completeCreate.mockImplementationOnce(() => {
        if (kind === "sync") throw new TypeError("synthetic method missing");
        return Promise.reject(Object.assign(new Error("synthetic unsupported"), { code: kind }));
      });
      send(create("not-sent", { userName: "new-user" }));
      await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "not-sent", code: "saveFailed" }));
      await finished();
      expect(bridge.api.getRequestOutcome).not.toHaveBeenCalled();
      expect(bridge.api.completeCreate).toHaveBeenCalledTimes(2);
      expect(callbacks.notice).not.toHaveBeenCalledWith("볼트에는 패스키가 저장되어 있지만 사이트 등록 여부를 확인하지 못했습니다.");
      await useAccountStore.getState().addAccount(createTestAccount({ title: "미전달 뒤 정상 저장" }));
      const disk = (await decoded()).accounts.flatMap((a) => a.passkeys ?? []);
      for (const rows of [passkeys(), disk]) {
        expect(rows.length).toBe(1);
        expect(rows[0].id === previous.id && rows[0].privateKey === previous.privateKey).toBe(true);
      }
      expect(useAccountStore.getState().accounts.some((a) => a.title === "미전달 뒤 정상 저장")).toBe(true);
    },
  );
  it("같은 열린 볼트의 PIN을 바꾸면 이전 Android 선택 표를 무효화하고 새 선택에서만 요청을 받는다", async () => {
    await seed();
    start();
    await ready();
    const oldEpoch = bridge.state.published!.epoch;
    const previous = await registered();
    await changePin(FILE, "8256");
    await vi.waitFor(() => expect(bridge.state.published?.epoch).not.toBe(oldEpoch));
    expect(bridge.state.published?.open).toBe(true);
    send(create("old-selection", { epoch: oldEpoch }));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "old-selection", code: "vaultChanged" }));
    expect(bridge.api.completeCreate).toHaveBeenCalledTimes(1);
    send(create("new-selection"));
    await vi.waitFor(() => expect(bridge.api.completeCreate).toHaveBeenCalledTimes(2));
    await finished();
    expect(passkeys().length).toBe(2);
    expect(passkeys().some((p) => p.id === previous.id)).toBe(true);
    expect((await decoded()).accounts.flatMap((a) => a.passkeys ?? []).length).toBe(2);
  });
  it("저장 I/O 실패는 안전한 코드만 알리고 실패한 키를 남기지 않는다", async () => {
    await seed();
    const before = await db.files.get(FILE);
    start();
    await ready();
    vi.spyOn(db.files, "put").mockRejectedValueOnce(new DOMException("SYNTHETIC_PRIVATE_MARKER", "QuotaExceededError"));
    send(create("io-failure"));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "io-failure", code: "saveFailed" }));
    await finished();
    expect(bridge.api.completeCreate).not.toHaveBeenCalled();
    expect(passkeys().length).toBe(0);
    expect(JSON.stringify((await decoded()).accounts) === JSON.stringify(useAccountStore.getState().accounts)).toBe(true);
    expect(JSON.stringify((await decoded()).accounts).includes("SYNTHETIC_PRIVATE_MARKER")).toBe(false);
    expect(localStorage.getItem("kiyo_error_log")?.includes("PASSKEY_SAVEFAILED")).toBe(true);
    expect(localStorage.getItem("kiyo_error_log")?.includes("SYNTHETIC_PRIVATE_MARKER")).toBe(false);
    expect(before?.encrypted).toBe(true);
  });

  it("네이티브 공개 상태 게시의 승인이 없으면 요청을 가져와 처리하지 않는다", async () => {
    await seed();
    bridge.api.publishVaultState.mockResolvedValueOnce({ accepted: false });
    start();
    await vi.waitFor(() => expect(callbacks.notice).toHaveBeenCalledWith("패스키 요청을 처리하지 못했습니다."));
    expect(bridge.api.getPendingRequest).not.toHaveBeenCalled();
  });
  it("잠금 해제를 기다리던 요청은 다른 볼트 선택이나 시간 초과 시 종료된다", async () => {
    await seed(OTHER);
    await seed();
    await lockVault();
    start();
    await ready();
    send(create("switch"));
    await vi.waitFor(() => expect(callbacks.needsAuth).toHaveBeenCalledTimes(1));
    const originalEpoch = bridge.state.published?.epoch;
    await setupVaultSession({ fileName: OTHER });
    await vi.waitFor(() => expect(bridge.state.published?.epoch).not.toBe(originalEpoch));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "switch", code: "vaultChanged" }));
    await vi.waitFor(() => expect(bridge.state.published?.open).toBe(false));
    send(create("expired", { remainingMs: 15 }));
    await vi.waitFor(() => expect(bridge.api.failRequest).toHaveBeenCalledWith({ id: "expired", code: "timeout" }));
    expect(bridge.api.completeCreate).not.toHaveBeenCalled();
  });
});

describe("018 생체 인증 응답의 볼트 경계", () => {
  it("맞는 볼트 키는 실제 파일을 열고 다른 파일로 변경된 뒤 온 응답은 어느 파일에도 적용하지 않는다", async () => {
    await seed(OTHER);
    await seed();
    const key = useSessionStore.getState().cryptoKey!;
    const encoded = toBase64(await exportKey(key));
    await lockVault();
    const first = vaultEpoch();
    await unlockVaultWithBiometric(FILE, first, encoded);
    expect(useSessionStore.getState().initialized).toBe(true);
    expect(useSessionStore.getState().activeFileName).toBe(FILE);
    await lockVault();
    const delayed = vaultEpoch();
    const originalA = await db.files.get(FILE);
    const originalB = await db.files.get(OTHER);
    await setupVaultSession({ fileName: OTHER });
    await expect(unlockVaultWithBiometric(FILE, delayed, encoded)).rejects.toThrow("VAULT_CHANGED");
    expect(useSessionStore.getState().activeFileName).toBe(OTHER);
    expect(useSessionStore.getState().cryptoKey).toBeNull();
    expect(JSON.stringify(await db.files.get(FILE)) === JSON.stringify(originalA)).toBe(true);
    expect(JSON.stringify(await db.files.get(OTHER)) === JSON.stringify(originalB)).toBe(true);
    await setupVaultSession({ fileName: FILE });
    await expect(unlockVaultWithBiometric(FILE, delayed, encoded)).rejects.toThrow("VAULT_CHANGED");
    expect(useSessionStore.getState().cryptoKey).toBeNull();
    expect(useAccountStore.getState().accounts.length).toBe(0);
  });
});
