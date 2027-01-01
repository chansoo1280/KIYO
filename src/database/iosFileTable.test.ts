import { beforeEach, describe, expect, it, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import type { KiyoVaultData } from "@/models/vault";
import type { FileRecord } from "./db";
import { iosFileTable, IOSVault, adoptIOSVaultRevision, clearIOSVaultRevisions } from "./iosFileTable";

const vault = (name: string): KiyoVaultData => ({ version: 1, fileName: name, updatedAt: 1, accounts: [], templates: [], metadata: [] });
const record = (id: string): FileRecord => ({ id, fileName: id, fileData: JSON.stringify(vault(id)), encrypted: false, createdAt: 1, updatedAt: 1 });
describe("iOS native storage port (mock bridge contract)", () => {
  beforeEach(() => {
    clearIOSVaultRevisions();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("ios");
    IOSVault.get = vi.fn();
    IOSVault.put = vi.fn();
    IOSVault.listMetadata = vi.fn();
    IOSVault.hasFiles = vi.fn();
    IOSVault.rename = vi.fn();
    IOSVault.remove = vi.fn();
  });

  it("reads only metadata through the native bridge and rejects storage failure", async () => {
    const metadata = [{ id: "a.json", fileName: "a.json", encrypted: true }];
    vi.mocked(IOSVault.listMetadata).mockResolvedValue({ records: metadata });
    vi.mocked(IOSVault.hasFiles).mockResolvedValue({ hasFiles: true });
    expect(await iosFileTable.getFileList()).toEqual(metadata);
    expect(await iosFileTable.getAllFileNames()).toEqual(["a.json"]);
    expect(await iosFileTable.hasFiles()).toBe(true);
    expect(IOSVault.get).not.toHaveBeenCalled();
    vi.mocked(IOSVault.listMetadata).mockRejectedValue(new Error("VAULT_STORAGE_FAILED"));
    await expect(iosFileTable.getFileList()).rejects.toThrow("VAULT_STORAGE_FAILED");
  });
  it("saves a new vault then uses the native revision from the committed record", async () => {
    vi.mocked(IOSVault.get).mockResolvedValueOnce({ record: null }).mockResolvedValueOnce({ record: { record: record("a.json"), revision: "v1" } });
    vi.mocked(IOSVault.put).mockResolvedValueOnce({ value: { record: record("a.json"), revision: "v1" } }).mockResolvedValueOnce({ value: { record: record("a.json"), revision: "v2" } });
    await iosFileTable.upsertFileRecord("a.json", vault("a.json"));
    await iosFileTable.upsertFileRecord("a.json", vault("a.json"));
    expect(IOSVault.put).toHaveBeenNthCalledWith(1, expect.objectContaining({ revision: undefined }));
    expect(IOSVault.put).toHaveBeenNthCalledWith(2, expect.objectContaining({ revision: "v1" }));
  });

  it("does not overwrite a record updated by the extension after the UI loaded it", async () => {
    adoptIOSVaultRevision("a.json", "v1");
    vi.mocked(IOSVault.get).mockResolvedValue({ record: { record: record("a.json"), revision: "v2" } });
    await expect(iosFileTable.upsertFileRecord("a.json", vault("a.json"))).rejects.toThrow("볼트가 다른 화면");
    expect(IOSVault.put).not.toHaveBeenCalled();
  });

  it("a metadata read does not adopt a newer revision into a stale UI session", async () => {
    adoptIOSVaultRevision("a.json", "v1");
    vi.mocked(IOSVault.get).mockResolvedValue({ record: { record: record("a.json"), revision: "v2" } });
    expect((await iosFileTable.getFileInfo("a.json")).revision).toBe("v2");
    await expect(iosFileTable.upsertFileRecord("a.json", vault("a.json"))).rejects.toThrow();
    expect(IOSVault.put).not.toHaveBeenCalled();
  });

  it("updates the revision after explicit successful rename", async () => {
    adoptIOSVaultRevision("old.json", "v1");
    vi.mocked(IOSVault.get).mockResolvedValueOnce({ record: { record: record("old.json"), revision: "v1" } })
      .mockResolvedValueOnce({ record: { record: record("new.json"), revision: "v2" } });
    vi.mocked(IOSVault.rename).mockResolvedValue({ value: { record: record("new.json"), revision: "v2" } });
    vi.mocked(IOSVault.put).mockResolvedValue({ value: { record: record("new.json"), revision: "v3" } });
    await iosFileTable.renameFileRecord("old.json", "new.json");
    await iosFileTable.upsertFileRecord("new.json", vault("new.json"));
    expect(IOSVault.put).toHaveBeenCalledWith(expect.objectContaining({ revision: "v2" }));
  });

  it("does not fall back to IndexedDB on native read error", async () => {
    vi.mocked(IOSVault.get).mockRejectedValue(new Error(" inaccessible"));
    await expect(iosFileTable.getFileRecord("a.json")).rejects.toThrow();
  });
});
