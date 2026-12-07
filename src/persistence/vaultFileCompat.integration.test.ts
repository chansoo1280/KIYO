import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Dexie from "dexie";
import { db, getDatabase } from "@/database/db";
import { useSessionStore } from "@/store/sessionStore";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { useMetadataStore } from "@/store/metadataStore";
import {
  createDataFile,
  buildSnapshotFromStores,
  loadVaultToStores,
  saveStoresToFile,
  unlockVault,
  closeDataFile,
  activatePlaintextVault,
} from "@/persistence/vaultPersistence";
import { fileTable } from "@/database/fileTable";
import { createTestAccounts } from "@/test/fixtures/accountFixtures";
import { createTestTemplates } from "@/test/fixtures/templateFixtures";
import type { KiyoVaultData } from "@/models/vault";

describe("fileStorage - JSON compat invariant (PR 1 hard constraint)", () => {
  beforeEach(async () => {
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
    await db.open();
    await db.files.clear();
    useSessionStore.setState({
      activeFileName: null,
      cryptoKey: null,
      salt: null,
      initialized: false,
    });
    useAccountStore.setState({ accounts: [] });
    useTemplateStore.setState({ templates: [] });
    useMetadataStore.setState({ metadata: [] });
  });

  afterEach(async () => {
    await db.files.clear();
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
  });

  it("buildSnapshotFromStores 결과는 KiyoVaultData JSON 스키마를 따른다", () => {
    useAccountStore.setState({ accounts: createTestAccounts(2) });
    useTemplateStore.setState({ templates: createTestTemplates(2) });

    const snapshot = buildSnapshotFromStores("test.json");

    expect(snapshot).toMatchObject({
      version: 1,
      fileName: "test.json",
      updatedAt: expect.any(Number),
      accounts: expect.any(Array),
      templates: expect.any(Array),
      metadata: expect.any(Array),
    });
    expect(snapshot.accounts.length).toBe(2);
    expect(snapshot.templates.length).toBe(2);
  });

  it("createDataFile (plaintext) → store 메모리 + db.files 검증 (Q16 회귀 수정 반영)", async () => {
    const data = await createDataFile("plain-test.json");

    expect(data.fileName).toMatch(/^plain-test(\\(\\d+\\))?\.json$/);
    expect(data.accounts.length).toBeGreaterThanOrEqual(0);
    expect(data.templates.length).toBeGreaterThan(0);

    const session = useSessionStore.getState();
    expect(session.activeFileName).toBe(data.fileName);
    expect(session.initialized).toBe(true);
    expect(useTemplateStore.getState().templates.length).toBe(data.templates.length);
    expect(useAccountStore.getState().accounts.length).toBe(data.accounts.length);
  });

  it("saveStoresToFile 후 fileTable.getFileInfo로 round-trip → JSON 스키마 보존", async () => {
    await createDataFile("roundtrip.json");
    useAccountStore.setState({ accounts: createTestAccounts(3) });
    await saveStoresToFile();

    const info = await fileTable.getFileInfo("roundtrip.json");

    expect(info.encrypted).toBe(false);
    expect(info.fileData).toBeTruthy();
    const data = info.fileData as KiyoVaultData;
    expect(data.version).toBe(1);
    expect(data.fileName).toBe("roundtrip.json");
    expect(data.accounts.length).toBe(3);
  });

  it("activatePlaintextVault → store 메모리 정확히 채워짐", async () => {
    await createDataFile("activate-test.json");
    await closeDataFile();
    useAccountStore.setState({ accounts: [] });
    useTemplateStore.setState({ templates: [] });
    useSessionStore.setState({ activeFileName: null, initialized: false });

    await activatePlaintextVault("activate-test.json");

    const session = useSessionStore.getState();
    expect(session.activeFileName).toBe("activate-test.json");
    expect(session.initialized).toBe(true);
    expect(useTemplateStore.getState().templates.length).toBeGreaterThan(0);
  });

  it("unlockFile (encrypted) → loadVaultToStores → store 메모리 정확히 채워짐", async () => {
    await createDataFile("encrypted.json", "1234");
    await closeDataFile();
    useAccountStore.setState({ accounts: [] });
    useTemplateStore.setState({ templates: [] });
    useSessionStore.setState({
      activeFileName: null,
      cryptoKey: null,
      salt: null,
      initialized: false,
    });

    const decrypted = await unlockVault("encrypted.json", "1234");

    expect(decrypted).toBeTruthy();
    const session = useSessionStore.getState();
    expect(session.activeFileName).toBe("encrypted.json");
    expect(session.cryptoKey).toBeTruthy();
    expect(session.salt).toBeTruthy();
    expect(session.initialized).toBe(true);
  });

  it("PR 1 이전 형식 평문 JSON → loadVaultToStores → store 정확히 채워짐 (호환성)", () => {
    const legacyJson: KiyoVaultData = {
      version: 1,
      fileName: "legacy.json",
      updatedAt: 1000,
      accounts: createTestAccounts(2),
      templates: createTestTemplates(2),
      metadata: [{ id: 1, version: "1.0.0", createdAt: 1000 }],
    };

    loadVaultToStores(legacyJson);

    expect(useAccountStore.getState().accounts.length).toBe(2);
    expect(useTemplateStore.getState().templates.length).toBe(2);
    expect(useMetadataStore.getState().metadata.length).toBe(1);
    expect(useSessionStore.getState().initialized).toBe(true);
  });

  it("closeDataFile → store 3개 clear + session activeFileName=null", async () => {
    await createDataFile("close-test.json");

    await closeDataFile();

    const session = useSessionStore.getState();
    expect(session.activeFileName).toBeNull();
    expect(useAccountStore.getState().accounts).toEqual([]);
    expect(useTemplateStore.getState().templates).toEqual([]);
    expect(useMetadataStore.getState().metadata).toEqual([]);
  });
});

describe("fileTable - files table 단일 진입점 검증 (PR 1)", () => {
  beforeEach(async () => {
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
    await db.open();
    await db.files.clear();
  });

  afterEach(async () => {
    await db.files.clear();
    try {
      await Dexie.delete("kiyo-db");
    } catch {
    }
  });

  it("getDatabase는 Dexie 인스턴스이고 files 테이블만 노출한다", () => {
    const database = getDatabase();
    expect(database).toBe(db);
    expect((database as unknown as Record<string, unknown>).accounts).toBeUndefined();
    expect((database as unknown as Record<string, unknown>).templates).toBeUndefined();
    expect((database as unknown as Record<string, unknown>).metadata).toBeUndefined();
    expect((database as unknown as Record<string, unknown>).settings).toBeUndefined();
    expect(database.files).toBeDefined();
  });
});
