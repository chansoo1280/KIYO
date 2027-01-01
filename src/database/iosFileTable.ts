import { Capacitor, registerPlugin } from "@capacitor/core";
import { fromBase64, toBase64 } from "@/crypto/crypto.utils";
import { isEncryptedKiyoVaultData, type EncryptedKiyoVaultData } from "@/crypto/encryption";
import type { KiyoVaultData } from "@/models/vault";
import type { FileRecord } from "@/database/db";
import type { ActiveFileInfo, FileListItem } from "@/database/fileTable";
import { FileStorageError } from "@/database/fileStorage.error";
import { normalizeDataFileName } from "@/files/externalFile";

interface VersionedVault {
  record: FileRecord;
  revision: string;
}
interface IOSVaultPlugin {
  listMetadata(): Promise<{ records: FileListItem[] }>;
  hasFiles(): Promise<{ hasFiles: boolean }>;
  get(options: { id: string }): Promise<{ record: VersionedVault | null }>;
  put(options: { record: string; revision?: string }): Promise<{ value: VersionedVault }>;
  rename(options: { id: string; name: string; revision: string }): Promise<{ value: VersionedVault }>;
  remove(options: { id: string; revision: string }): Promise<void>;
}
export const IOSVault = registerPlugin<IOSVaultPlugin>("KiyoVaultStore");
export const isIOS = () => Capacitor.getPlatform() === "ios";
const revisions = new Map<string, string>();
export function adoptIOSVaultRevision(name: string, revision?: string) {
  if (isIOS() && revision) revisions.set(name, revision);
}
export function clearIOSVaultRevisions() { revisions.clear(); }

const read = async (id: string) => (await IOSVault.get({ id })).record;
const metadata = async () => (await IOSVault.listMetadata()).records;
const remember = ({record, revision}: VersionedVault) => revisions.set(record.id, revision);

export const iosFileTable = {
  async getFileRecord(name: string): Promise<FileRecord | null> {
    const value = await read(name);
    return value ? { ...value.record, revision: value.revision } : null;
  },
  async getFileInfo(name: string): Promise<ActiveFileInfo> {
    const value = await read(name);
    if (!value) return { activeFileName: null, salt: null, encrypted: false, fileData: null };
    const parsed: unknown = JSON.parse(value.record.fileData);
    const info = { activeFileName: value.record.fileName, revision: value.revision };
    if (isEncryptedKiyoVaultData(parsed)) {
      return { ...info, encrypted: true, salt: fromBase64(parsed.salt), fileData: parsed };
    }
    return { ...info, encrypted: false, salt: null, fileData: parsed as KiyoVaultData };
  },
  async getFileList(): Promise<FileListItem[]> {
    return metadata();
  },
  async hasFiles(): Promise<boolean> {
    return (await IOSVault.hasFiles()).hasFiles;
  },
  async getAllFileNames(): Promise<string[]> {
    return (await metadata()).map(({ fileName }) => fileName);
  },
  async upsertFileRecord(name: string, data: KiyoVaultData | EncryptedKiyoVaultData): Promise<void> {
    const prior = await read(name);
    const revision = revisions.get(name);
    if (prior && prior.revision !== revision) throw new Error("볼트가 다른 화면에서 변경되었습니다. 저장하지 않은 변경을 확인한 후 잠금을 풀어 다시 시도해 주십시오.");
    if (!prior && revision) throw FileStorageError.fileNotFound(name);
    const encrypted = isEncryptedKiyoVaultData(data);
    const record: FileRecord = {
      id: name, fileName: name, fileData: JSON.stringify(data), encrypted,
      salt: encrypted ? data.salt : undefined, createdAt: prior?.record.createdAt ?? Date.now(), updatedAt: Date.now(),
    };
    const { value } = await IOSVault.put({ record: JSON.stringify(record), revision });
    remember(value);
  },
  async updateFileRecord(name: string, salt?: Uint8Array): Promise<void> {
    const prior = await read(name);
    if (!prior) return;
    if (prior.revision !== revisions.get(name)) throw new Error("VAULT_CHANGED");
    const record = { ...prior.record, salt: salt ? toBase64(salt) : undefined, updatedAt: Date.now() };
    remember((await IOSVault.put({ record: JSON.stringify(record), revision: prior.revision })).value);
  },
  async resolveFileName(desired: string): Promise<string> {
    const name = normalizeDataFileName(desired);
    const existing = new Set(await this.getAllFileNames());
    if (!existing.has(name)) return name;
    const base = name.replace(/\.json$/, "");
    const suffix = base.match(/\((\d+)\)$/);
    const stem = suffix ? base.slice(0, -suffix[0].length) : base;
    for (let i = suffix ? Number(suffix[1]) + 1 : 1; ; i++) {
      const next = `${stem}(${i}).json`;
      if (!existing.has(next)) return next;
    }
  },
  async renameFileRecord(id: string, name: string): Promise<void> {
    if (!name) throw FileStorageError.invalidFileName(name);
    if (id === name) return;
    const prior = await read(id);
    if (!prior) throw FileStorageError.fileNotFound(id);
    if (prior.revision !== revisions.get(id)) throw new Error("VAULT_CHANGED");
    remember((await IOSVault.rename({ id, name, revision: prior.revision })).value);
    revisions.delete(id);
  },
  async deleteFileRecord(id: string): Promise<void> {
    if (!id) throw FileStorageError.invalidFileName(id);
    const prior = await read(id);
    if (!prior) throw FileStorageError.fileNotFound(id);
    const activeRevision = revisions.get(id);
    if (activeRevision && activeRevision !== prior.revision) throw new Error("VAULT_CHANGED");
    await IOSVault.remove({ id, revision: prior.revision });
    revisions.delete(id);
  },
};
