import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Dexie from "dexie";
import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { FileStorageErrorCode } from "@/database/fileStorage.error";
import { useSessionStore } from "@/store/sessionStore";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { useMetadataStore } from "@/store/metadataStore";
import {
  closeDataFile,
  createDataFile,
  lockVault,
  renameVault,
  unlockVault,
} from "@/persistence/vaultPersistence";
import { createTestAccounts } from "@/test/fixtures/accountFixtures";
import type { KiyoVaultData } from "@/models/vault";

describe("파일 이름 변경 (renameVault / fileTable.renameFileRecord)", () => {
  beforeEach(async () => {
    try {
      await Dexie.delete("kiyo-db");
    } catch {
      // ignore
    }
    await db.open();
    await db.files.clear();
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useAccountStore.setState({ accounts: [] });
    useTemplateStore.setState({ templates: [] });
    useMetadataStore.setState({ metadata: [] });
  });

  afterEach(async () => {
    await db.files.clear();
  });

  describe("fileTable.renameFileRecord", () => {
    it("새 이름으로 행을 옮기고 옛 행은 지우며 createdAt은 유지한다", async () => {
      await createDataFile("old.json");
      const before = await fileTable.getFileRecord("old.json");

      await fileTable.renameFileRecord("old.json", "new.json");

      expect(await fileTable.getFileRecord("old.json")).toBeNull();
      const after = await fileTable.getFileRecord("new.json");
      expect(after?.id).toBe("new.json");
      expect(after?.fileName).toBe("new.json");
      expect(after?.createdAt).toBe(before?.createdAt);
      expect(after?.fileData).toBe(before?.fileData);
    });

    it("같은 이름의 파일이 있으면 FILE_ALREADY_EXISTS로 막고 아무것도 바꾸지 않는다", async () => {
      await createDataFile("a.json");
      await createDataFile("b.json");

      await expect(fileTable.renameFileRecord("a.json", "b.json")).rejects.toMatchObject({
        code: FileStorageErrorCode.FILE_ALREADY_EXISTS,
      });
      expect((await fileTable.getAllFileNames()).sort()).toEqual(["a.json", "b.json"]);
    });

    it("옛 파일이 없으면 FILE_NOT_FOUND", async () => {
      await expect(fileTable.renameFileRecord("none.json", "x.json")).rejects.toMatchObject({
        code: FileStorageErrorCode.FILE_NOT_FOUND,
      });
    });
  });

  describe("renameVault", () => {
    it("평문 파일: 세션 이름과 파일 안의 fileName이 새 이름으로 바뀐다", async () => {
      await createDataFile("plain.json");
      useAccountStore.setState({ accounts: createTestAccounts(2) });

      const result = await renameVault("renamed");

      expect(result).toBe("renamed.json");
      expect(useSessionStore.getState().activeFileName).toBe("renamed.json");
      expect(await fileTable.getAllFileNames()).toEqual(["renamed.json"]);
      const info = await fileTable.getFileInfo("renamed.json");
      const data = info.fileData as KiyoVaultData;
      expect(data.fileName).toBe("renamed.json");
      expect(data.accounts).toHaveLength(2);
    });

    it("암호화 파일: 이름을 바꿔도 같은 PIN으로 열리고 데이터가 그대로다", async () => {
      await createDataFile("secret.json", "1234");
      useAccountStore.setState({ accounts: createTestAccounts(3) });

      await renameVault("vault2");
      await lockVault();
      await closeDataFile();

      const info = await fileTable.getFileInfo("vault2.json");
      expect(info.encrypted).toBe(true);
      const decrypted = await unlockVault("vault2.json", "1234");
      expect(decrypted?.fileName).toBe("vault2.json");
      expect(decrypted?.accounts).toHaveLength(3);
    });

    it("이름이 같으면 아무것도 하지 않는다", async () => {
      await createDataFile("same.json");
      const before = await fileTable.getFileRecord("same.json");

      expect(await renameVault("same")).toBe("same.json");
      expect(await fileTable.getFileRecord("same.json")).toEqual(before);
    });

    it("같은 이름의 다른 파일이 있으면 실패하고 세션은 그대로다", async () => {
      await createDataFile("taken.json");
      await createDataFile("mine.json");

      await expect(renameVault("taken")).rejects.toMatchObject({
        code: FileStorageErrorCode.FILE_ALREADY_EXISTS,
      });
      expect(useSessionStore.getState().activeFileName).toBe("mine.json");
    });

    it("열린 파일이 없으면 실패한다", async () => {
      await expect(renameVault("x")).rejects.toThrow("활성 데이터 파일이 없습니다.");
    });
  });
});
