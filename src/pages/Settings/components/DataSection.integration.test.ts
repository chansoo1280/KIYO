import { createElement } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, screen, waitFor, cleanup, within, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dexie from "dexie";

const mocks = vi.hoisted(() => ({
  saveFile: vi.fn(),
  pickBackupFolder: vi.fn(),
  writeToUri: vi.fn(),
  checkUriPermission: vi.fn(),
  releaseUriPermission: vi.fn(),
  secrets: new Map<string, string>(),
}));

vi.mock("@capacitor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@capacitor/core")>();
  return { ...actual, Capacitor: { ...actual.Capacitor, isNativePlatform: () => true, getPlatform: () => "web" } };
});

vi.mock("@/plugins/kiyofile", () => ({
  KiyoFile: {
    saveFile: mocks.saveFile,
    pickBackupFolder: mocks.pickBackupFolder,
    writeToUri: mocks.writeToUri,
    checkUriPermission: mocks.checkUriPermission,
    releaseUriPermission: mocks.releaseUriPermission,
  },
}));

vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    set: vi.fn(async ({ name, value }: { name: string; value: string }) => { mocks.secrets.set(name, value); }),
    get: vi.fn(async ({ name }: { name: string }) => ({ value: mocks.secrets.get(name) ?? null })),
    remove: vi.fn(async ({ name }: { name: string }) => { mocks.secrets.delete(name); }),
    removeByPrefix: vi.fn(async ({ prefix }: { prefix: string }) => {
      for (const key of mocks.secrets.keys()) if (key.startsWith(prefix)) mocks.secrets.delete(key);
    }),
  },
}));

import { DataSection } from "./DataSection";
import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { clearBackupKeyCache } from "@/persistence/backupSecrets";
import { createDataFile, lockVault } from "@/persistence/vaultPersistence";

const setup = async () => {
  await createDataFile("synthetic.json", "1111");
  await act(async () => { render(createElement(MemoryRouter, null, createElement(DataSection))); });
};

const manualExport = async (fileName: string) => {
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("파일 이름"), { target: { value: fileName } });
  fireEvent.change(within(dialog).getByTestId("export-password"), { target: { value: "fixture-password" } });
  fireEvent.change(within(dialog).getByTestId("export-password-confirm"), { target: { value: "fixture-password" } });
  await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "저장" })); });
};

const selectBackupFolder = async () => {
  fireEvent.click(screen.getByRole("switch", { name: "자동 백업 꺼짐" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("현재 PIN"), { target: { value: "1111" } });
  fireEvent.change(within(dialog).getByLabelText("자동백업 비밀번호"), { target: { value: "fixture-backup" } });
  fireEvent.change(within(dialog).getByLabelText("비밀번호 확인"), { target: { value: "fixture-backup" } });
  await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "설정" })); });
  const folderButton = await screen.findByRole("button", { name: "폴더 선택" }, { timeout: 5000 });
  await act(async () => { fireEvent.click(folderButton); });
};

describe("외부 백업 완료와 취소 표시", () => {
  beforeEach(async () => {
    await Dexie.delete("kiyo-db");
    await db.open();
    mocks.secrets.clear();
    clearBackupKeyCache();
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useSettingsStore.setState({ autoBackupEnabled: false, autoBackupUri: null, autoBackupNotice: null });
    useAutoBackupStatusStore.getState().setStatus("idle");
    useUnsavedChangesStore.getState().reset();
    mocks.saveFile.mockReset().mockResolvedValue({ success: true, uri: "content://fixture/manual", cancelled: false });
    mocks.pickBackupFolder.mockReset().mockResolvedValue({ success: true, uri: "content://fixture/tree" });
    mocks.writeToUri.mockReset().mockResolvedValue({ success: true });
    mocks.checkUriPermission.mockReset().mockResolvedValue({ hasPermission: true, folderAccessible: true });
    mocks.releaseUriPermission.mockReset().mockResolvedValue(undefined);
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await lockVault();
    await db.files.clear();
  });

  it("덮어쓰기 확인을 취소하면 저장을 완료했다고 안내하지 않는다", async () => {
    await setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await manualExport("synthetic");
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(mocks.saveFile).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("백업 파일을 저장했습니다.")).not.toBeInTheDocument();
  });

  it("파일 저장 화면에서 취소하면 오류도 완료 안내도 없이 닫힌다", async () => {
    await setup();
    mocks.saveFile.mockResolvedValue({ success: false, cancelled: true });
    await manualExport("different");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.saveFile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("백업 파일을 저장했습니다.")).not.toBeInTheDocument();
  });

  it("파일 쓰기에 실패하면 완료 안내 없이 창에 오류를 보인다", async () => {
    await setup();
    mocks.saveFile.mockRejectedValue(new Error("Failed to save file"));
    await manualExport("different");
    expect(await within(screen.getByRole("dialog")).findByText(/오류가 발생했습니다/)).toBeVisible();
    expect(screen.queryByText("백업 파일을 저장했습니다.")).not.toBeInTheDocument();
  });

  it("실제 파일 작업 성공을 반환하면 수동 백업 완료 안내가 표시된다", async () => {
    await setup();
    await manualExport("different");
    expect(await screen.findByText("백업 파일을 저장했습니다.")).toBeVisible();
    expect(mocks.saveFile).toHaveBeenCalledTimes(1);
  });

  it("폴더 선택 후 내부 저장은 성공해도 외부 쓰기가 실패하면 첫 백업 완료라고 표시하지 않는다", async () => {
    await setup();
    mocks.writeToUri.mockResolvedValue({ success: false, errorCode: "NO_SPACE" });
    await selectBackupFolder();
    await waitFor(() => expect(mocks.writeToUri).toHaveBeenCalledTimes(1), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole("button", { name: "폴더 선택" })).not.toBeInTheDocument());
    expect(await screen.findByText(/백업 폴더의 저장 공간이 부족합니다/)).toBeVisible();
    expect(useAutoBackupStatusStore.getState().status).toBe("noSpace");
    expect(useUnsavedChangesStore.getState().saveFailed).toBe(false);
    expect(screen.queryByText(/첫 백업이 완료되었습니다/)).not.toBeInTheDocument();
    expect(screen.getByText(/첫 백업은 아직 하지 못했습니다/)).toBeVisible();
  });

  it("앱 안의 저장이 실패하면 첫 백업 완료라고 표시하지 않는다", async () => {
    await setup();
    vi.spyOn(fileTable, "upsertFileRecord").mockRejectedValue(new Error("write failed"));
    await selectBackupFolder();
    expect(await screen.findByText(/첫 백업은 아직 하지 못했습니다/, {}, { timeout: 5000 })).toBeVisible();
    expect(mocks.writeToUri).not.toHaveBeenCalled();
  });

  it("외부 쓰기 성공 후에는 첫 백업 완료 안내가 표시된다", async () => {
    await setup();
    await selectBackupFolder();
    expect(await screen.findByText(/첫 백업이 완료되었습니다/, {}, { timeout: 5000 })).toBeVisible();
    expect(mocks.writeToUri).toHaveBeenCalledTimes(1);
    expect(useAutoBackupStatusStore.getState().status).toBe("ok");
  });

  it("폴더를 계속 쓸 권한을 받지 못하면 다른 폴더를 고르라고 알리고 자동 백업을 켜지 않는다", async () => {
    await setup();
    mocks.pickBackupFolder.mockResolvedValue({ success: false, errorCode: "PERSIST_FAILED" });
    await selectBackupFolder();
    expect(await screen.findByText(/다른 폴더를 골라 주십시오/)).toBeVisible();
    expect(screen.getByRole("switch", { name: "자동 백업 꺼짐" })).toBeInTheDocument();
    expect(mocks.writeToUri).not.toHaveBeenCalled();
    expect(mocks.secrets.size).toBe(0);
  });
});
