import { createElement } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, screen, cleanup, within, act } from "@testing-library/react";
import Dexie from "dexie";

const device = vi.hoisted(() => ({
  key: null as string | null,
  storeKey: vi.fn(),
  deleteKey: vi.fn(),
}));

vi.mock("@/plugins/kiyosecurekey", () => ({
  KiyoSecureKey: {
    hasKey: vi.fn(async () => ({ exists: device.key !== null })),
    isBiometryAvailable: vi.fn(async () => ({ available: true, type: "fingerprint" })),
    storeKey: device.storeKey,
    deleteKey: device.deleteKey,
  },
}));

vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    set: vi.fn().mockResolvedValue(undefined),
    get: vi.fn().mockResolvedValue({ value: null }),
    remove: vi.fn().mockResolvedValue(undefined),
    removeByPrefix: vi.fn().mockResolvedValue(undefined),
  },
}));

import { SecuritySection } from "./SecuritySection";
import { exportKey } from "@/crypto/encryption";
import { toBase64 } from "@/crypto/crypto.utils";
import { db } from "@/database/db";
import { createDataFile, lockVault, unlockVaultWithBiometric } from "@/persistence/vaultPersistence";
import { vaultEpoch } from "@/persistence/vaultWriteQueue";
import { useSessionStore } from "@/store/sessionStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";

const currentKey = async () => toBase64(await exportKey(useSessionStore.getState().cryptoKey!));

const changePin = async () => {
  await act(async () => { render(createElement(SecuritySection)); });
  fireEvent.click(screen.getByRole("button", { name: "PIN 변경" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("현재 PIN"), { target: { value: "1111" } });
  fireEvent.change(within(dialog).getByLabelText("새 PIN"), { target: { value: "2222" } });
  fireEvent.change(within(dialog).getByLabelText("PIN 확인"), { target: { value: "2222" } });
  await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "변경" })); });
};

describe("PIN 변경 뒤 생체인증 (biometric-unlock.md 3.1)", () => {
  beforeEach(async () => {
    await Dexie.delete("kiyo-db");
    await db.open();
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useUnsavedChangesStore.getState().reset();
    device.storeKey.mockReset().mockImplementation(async ({ key }: { key: string }) => { device.key = key; });
    device.deleteKey.mockReset().mockImplementation(async () => { device.key = null; });
    await createDataFile("v.json", "1111");
    device.key = await currentKey();
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.files.clear();
  });

  it("인증하면 새 키를 저장해 생체인증으로 볼트가 열린다", async () => {
    await changePin();

    expect(await screen.findByText(/생체인증도 새 PIN에 맞게 다시 등록했어요/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("switch", { name: "생체인증 로그인 켜짐" })).toBeInTheDocument();

    await act(async () => { await lockVault(); });
    await act(async () => { await unlockVaultWithBiometric("v.json", vaultEpoch(), device.key!); });
    expect(useSessionStore.getState().initialized).toBe(true);
  });

  it("생체인증을 취소하면 PIN은 바뀌고, 옛 키를 남기지 않고 껐다고 알린다", async () => {
    device.storeKey.mockRejectedValue(new Error("canceled"));
    const oldKey = device.key;
    await changePin();

    expect(await screen.findByText(/생체인증을 확인하지 못해 껐어요/)).toBeInTheDocument();
    expect(screen.queryByText(/다시 등록했어요/)).toBeNull();
    expect(screen.getByRole("switch", { name: "생체인증 로그인 꺼짐" })).toBeInTheDocument();
    expect(device.key).toBeNull();
    expect(await currentKey()).not.toBe(oldKey);
  });

  it("옛 키를 지우지도 새로 등록하지도 못하면 껐다고 알리지 않는다", async () => {
    device.deleteKey.mockRejectedValue(new Error("delete failed"));
    device.storeKey.mockRejectedValue(new Error("canceled"));
    await changePin();

    expect(await screen.findByText(/껐다가 다시 켜 주세요/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "생체인증 로그인 켜짐" })).toBeInTheDocument();
  });

  it("PIN 변경을 저장하지 못하면 창에 사유를 보이고 옛 생체인증 키를 그대로 둔다", async () => {
    const oldKey = device.key;
    vi.spyOn(db.files, "put").mockRejectedValue(new DOMException("full", "QuotaExceededError"));
    await changePin();

    expect(await within(screen.getByRole("dialog")).findByText("저장 공간이 부족합니다.")).toBeInTheDocument();
    expect(screen.queryByText(/PIN이 변경되었습니다/)).toBeNull();
    expect(device.deleteKey).not.toHaveBeenCalled();
    expect(device.key).toBe(oldKey);
    expect(await currentKey()).toBe(oldKey);
  });

  it("생체인증을 쓰지 않던 볼트에서는 인증을 묻지 않는다", async () => {
    device.key = null;
    await changePin();

    expect(await screen.findByText("PIN이 변경되었습니다.")).toBeInTheDocument();
    expect(device.storeKey).not.toHaveBeenCalled();
  });
});
