import { describe, it, expect, beforeEach } from "vitest";
import { useSessionStore } from "./sessionStore";
import { createCryptoKey, decryptData, encryptData, exportKey } from "@/crypto/encryption";
import { toBase64 } from "@/crypto/crypto.utils";
import type { KiyoVaultData } from "@/models/vault";

const fakeKey = {} as CryptoKey;
const salt = new Uint8Array([1, 2, 3]);

describe("sessionStore lockReason", () => {
  beforeEach(() => {
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: fakeKey, salt, lockReason: null });
  });

  it("자동 잠금으로 키를 지우면 사유를 남긴다", async () => {
    await useSessionStore.getState().clearCryptoKey("auto");
    expect(useSessionStore.getState().cryptoKey).toBeNull();
    expect(useSessionStore.getState().lockReason).toBe("auto");
  });

  it("사유 없이 키를 지우면 사유를 남기지 않는다", async () => {
    await useSessionStore.getState().clearCryptoKey();
    expect(useSessionStore.getState().lockReason).toBeNull();
  });

  it("다시 잠금 해제하면 사유를 지운다", async () => {
    await useSessionStore.getState().clearCryptoKey("auto");
    await useSessionStore.getState().setCryptoKey(fakeKey, salt);
    expect(useSessionStore.getState().lockReason).toBeNull();
  });

  it("파일을 닫으면 사유를 지운다", async () => {
    await useSessionStore.getState().clearCryptoKey("auto");
    await useSessionStore.getState().clearSession();
    expect(useSessionStore.getState().lockReason).toBeNull();
  });

  it("lockReason은 저장소에 남기지 않는다", async () => {
    await useSessionStore.getState().clearCryptoKey("auto");
    const persisted = localStorage.getItem("kiyo-session") ?? "";
    expect(persisted).not.toContain("lockReason");
  });
});

describe("sessionStore 키 복원과 저장", () => {
  beforeEach(() => {
    localStorage.clear();
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: null, salt: null, lockReason: "auto" });
  });

  it("base64 키로 복원한 키가 원래 키로 암호화한 데이터를 푼다", async () => {
    const { key, salt: keySalt } = await createCryptoKey("1234");
    const data = { version: 1, fileName: "vault.json", updatedAt: 1, accounts: [], templates: [], metadata: [] } as unknown as KiyoVaultData;
    const encrypted = await encryptData(data, key, keySalt);

    await useSessionStore.getState().setCryptoKeyFromBase64(toBase64(await exportKey(key)), keySalt);

    const state = useSessionStore.getState();
    expect(state.lockReason).toBeNull();
    expect(state.salt).toBe(keySalt);
    expect([...state.cryptoKey!.usages].sort()).toEqual(["decrypt", "encrypt"]);
    expect(await decryptData(encrypted, state.cryptoKey!)).toEqual(data);
    const reencrypted = await encryptData(data, state.cryptoKey!, keySalt);
    expect(await decryptData(reencrypted, key)).toEqual(data);
  });

  it("암호화 키는 저장소에 남기지 않는다", async () => {
    const { key, salt: keySalt } = await createCryptoKey("1234");
    await useSessionStore.getState().setCryptoKey(key, keySalt);
    const persisted = JSON.parse(localStorage.getItem("kiyo-session") ?? "{}");
    expect(persisted.state.activeFileName).toBe("vault.json");
    expect(persisted.state).not.toHaveProperty("cryptoKey");
  });
});
