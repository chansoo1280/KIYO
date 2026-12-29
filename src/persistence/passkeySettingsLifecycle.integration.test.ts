import { beforeEach, expect, it, vi } from "vitest";
import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { createDataFile, renameVault, deleteVault, openImportedDataFile } from "./vaultPersistence";
import { useSettingsStore } from "@/store/settingsStore";
const disabled = () => useSettingsStore.getState().passkeyDisabledFiles;
beforeEach(async () => {
  await db.files.clear();
  useSettingsStore.setState({ passkeyDisabledFiles: ["old.json", "taken.json", "unrelated.json"], autofillEnabledFiles: [] });
});
it("생성·이름 변경·삭제·가져오기의 실제 파일과 사용 설정이 대응하고 다른 볼트는 보존된다", async () => {
  const snapshot = await createDataFile("old", "1111");
  expect(disabled()).toEqual(["taken.json", "unrelated.json"]);
  useSettingsStore.getState().setPasskeyEnabled("old.json", false);
  await renameVault("new");
  expect(disabled()).toEqual(["taken.json", "unrelated.json", "new.json"]);
  expect(await fileTable.getFileRecord("new.json")).not.toBeNull();
  await deleteVault("new.json");
  expect(disabled()).toEqual(["taken.json", "unrelated.json"]);
  await openImportedDataFile(JSON.stringify(snapshot), "", "taken.json");
  expect(disabled()).toEqual(["unrelated.json"]);
  expect(await fileTable.getFileRecord("taken.json")).not.toBeNull();
});
it("같은 이름의 가져오기는 새 결과 파일만 기본값이고 원래 파일은 계속 꺼져 있다", async () => {
  const sample = await createDataFile("old", "1111");
  useSettingsStore.getState().setPasskeyEnabled("old.json", false);
  useSettingsStore.getState().setPasskeyEnabled("old(1).json", false);
  const imported = await openImportedDataFile(JSON.stringify(sample), "", "old.json");
  expect(imported.fileName).toBe("old(1).json");
  expect(disabled()).toContain("old.json");
  expect(disabled()).not.toContain(imported.fileName);
});
it("쓰기 실패·이름 충돌·잘못된 복원·삭제 실패 시 기존 설정을 지우지 않는다", async () => {
  const before = [...disabled()];
  const put = vi.spyOn(fileTable, "upsertFileRecord").mockRejectedValueOnce(new Error("WRITE_FAILED"));
  await expect(createDataFile("old", "1111")).rejects.toThrow();
  put.mockRestore();
  expect(disabled()).toEqual(before);
  await createDataFile("taken");
  await createDataFile("old", "1111");
  useSettingsStore.getState().setPasskeyEnabled("old.json", false);
  const current = [...disabled()];
  await expect(renameVault("taken")).rejects.toThrow();
  await expect(openImportedDataFile("{}", "", "old.json")).rejects.toThrow();
  await expect(deleteVault("unrelated.json")).rejects.toThrow();
  expect(disabled()).toEqual(current);
});
