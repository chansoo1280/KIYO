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
import { KiyoSecureKey } from "@/plugins/kiyosecurekey";
import { exportKey } from "@/crypto/encryption";
import { toBase64 } from "@/crypto/crypto.utils";
import { db } from "@/database/db";
import { createDataFile, lockVault, unlockVaultWithBiometric } from "@/persistence/vaultPersistence";
import { vaultEpoch } from "@/persistence/vaultWriteQueue";
import { useSessionStore } from "@/store/sessionStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";

const currentKey = async () => toBase64(await exportKey(useSessionStore.getState().cryptoKey!));

const changePin = async (currentPin = "1111") => {
  await act(async () => { render(createElement(SecuritySection)); });
  fireEvent.click(screen.getByRole("button", { name: "PIN 변경" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("현재 PIN"), { target: { value: currentPin } });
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

    expect(await screen.findByText(/생체인증도 새 PIN에 맞게 다시 등록했습니다/)).toBeInTheDocument();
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

    expect(await screen.findByText(/생체인증을 확인하지 못해 껐습니다/)).toBeInTheDocument();
    expect(screen.queryByText(/다시 등록했습니다/)).toBeNull();
    expect(screen.getByRole("switch", { name: "생체인증 로그인 꺼짐" })).toBeInTheDocument();
    expect(device.key).toBeNull();
    expect(await currentKey()).not.toBe(oldKey);
  });

  it("옛 키를 지우지도 새로 등록하지도 못하면 껐다고 알리지 않는다", async () => {
    device.deleteKey.mockRejectedValue(new Error("delete failed"));
    device.storeKey.mockRejectedValue(new Error("canceled"));
    await changePin();

    expect(await screen.findByText(/껐다가 다시 켜 주십시오/)).toBeInTheDocument();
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

  it("현재 PIN이 틀리면 창에 사유를 보이고 PIN도 생체인증 키도 바꾸지 않는다", async () => {
    const oldKey = device.key;
    await changePin("9999");

    expect(await within(screen.getByRole("dialog")).findByText("현재 PIN이 올바르지 않습니다.")).toBeInTheDocument();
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

describe("PIN 설정과 생체인증 등록 실패 안내", () => {
  const biometricSwitch = (state: "켜짐" | "꺼짐") =>
    screen.getByRole("switch", { name: `생체인증 로그인 ${state}` });

  const openSection = async (pin?: string) => {
    await createDataFile("v.json", pin);
    await act(async () => { render(createElement(SecuritySection)); });
  };

  const registerBiometric = async () => {
    await act(async () => { fireEvent.click(biometricSwitch("꺼짐")); });
    const dialog = screen.getByRole("dialog", { name: "생체인증 등록" });
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "등록하기" })); });
  };

  beforeEach(async () => {
    await Dexie.delete("kiyo-db");
    await db.open();
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useUnsavedChangesStore.getState().reset();
    device.key = null;
    device.storeKey.mockReset().mockImplementation(async ({ key }: { key: string }) => { device.key = key; });
    device.deleteKey.mockReset().mockImplementation(async () => { device.key = null; });
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.files.clear();
  });

  it("PIN 없는 파일에 PIN을 처음 정하다 저장하지 못하면 창에 사유를 보이고 암호화됐다고 하지 않는다", async () => {
    await openSection();
    vi.spyOn(db.files, "put").mockRejectedValue(new DOMException("full", "QuotaExceededError"));
    fireEvent.click(screen.getByRole("button", { name: "PIN 설정" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("PIN"), { target: { value: "2222" } });
    fireEvent.change(within(dialog).getByLabelText("PIN 확인"), { target: { value: "2222" } });
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "설정" })); });

    expect(await within(screen.getByRole("dialog")).findByText("저장 공간이 부족합니다.")).toBeInTheDocument();
    expect(screen.queryByText(/PIN이 설정되었습니다/)).toBeNull();
    expect(useSessionStore.getState().cryptoKey).toBeNull();
    expect((await db.files.get("v.json"))?.encrypted).toBe(false);
  });

  it("등록에 성공하면 켜졌다고 알린다", async () => {
    await openSection("1111");
    await registerBiometric();

    expect(screen.getByText("생체인증이 활성화되었습니다.")).toBeInTheDocument();
    expect(biometricSwitch("켜짐")).toBeInTheDocument();
    expect(device.key).toBe(await currentKey());
  });

  it("등록에 실패하면 창을 닫고 실패를 알리며 스위치는 꺼진 채로 둔다", async () => {
    device.storeKey.mockRejectedValue(new Error("canceled"));
    await openSection("1111");
    await registerBiometric();

    expect(screen.getByText("생체인증 설정에 실패했습니다.")).toBeInTheDocument();
    expect(screen.queryByText("생체인증이 활성화되었습니다.")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(biometricSwitch("꺼짐")).toBeInTheDocument();
  });

  it("기기에 생체정보가 없으면 등록 창을 열지 않고 이유를 알린다", async () => {
    vi.mocked(KiyoSecureKey.isBiometryAvailable).mockResolvedValueOnce({ available: false, type: "none" });
    await openSection("1111");
    await act(async () => { fireEvent.click(biometricSwitch("꺼짐")); });

    expect(screen.getByText("생체인증 하드웨어가 없거나 등록된 생체정보가 없습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(biometricSwitch("꺼짐")).toBeInTheDocument();
  });

  it("끄다가 키를 지우지 못하면 실패를 알리고 스위치는 켜진 채로 둔다", async () => {
    device.key = "stored";
    device.deleteKey.mockRejectedValue(new Error("delete failed"));
    await openSection("1111");
    await act(async () => { fireEvent.click(biometricSwitch("켜짐")); });

    expect(screen.getByText("생체인증 비활성화에 실패했습니다.")).toBeInTheDocument();
    expect(biometricSwitch("켜짐")).toBeInTheDocument();
  });
});
