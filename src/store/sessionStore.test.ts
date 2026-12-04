import { describe, it, expect, beforeEach } from "vitest";
import { useSessionStore } from "./sessionStore";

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
