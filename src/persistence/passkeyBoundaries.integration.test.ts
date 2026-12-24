import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { KiyoFile } from "@/plugins/kiyofile";
import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import type { Account } from "@/models/account";
import type { AccountPasskey } from "@/models/passkey";
import type { KiyoVaultData } from "@/models/vault";
import { decryptData, encryptData } from "@/crypto/encryption";
import { decryptExportData, isEncryptedKiyoExportData } from "@/crypto/exportEncryption";
import { createEncryptedVault } from "./vaultEnvelope";
import { backupDataFile, openImportedDataFile, saveStoresToFile } from "./vaultPersistence";

vi.mock("@/plugins/kiyobackupsecret", () => ({ KiyoBackupSecret: { remove: vi.fn().mockResolvedValue(undefined) } }));
vi.mock("@/plugins/kiyofile", () => ({ KiyoFile: { saveFile: vi.fn() } }));

const legacyVault = (): KiyoVaultData => JSON.parse(readFileSync(
  path.resolve(process.cwd(), "e2e/fixtures/vault-files/v1-plain.json"), "utf8",
));
const key: AccountPasskey = { id: "fixture-credential", rpId: "example.test", rpName: "example",
  userHandle: "user-handle", userName: "study", privateKey: "NOT-A-KEY__BOUNDARY_FIXTURE", createdAt: 100 };
const withPasskey = (): KiyoVaultData => {
  const file = legacyVault();
  return { ...file, accounts: file.accounts.map((a) => ({ ...a, passkeys: [key] })) };
};
const pin = "1357";
const exportPassword = "fixture-only-2026";
const stored = () => useAccountStore.getState().accounts;

describe("v1 파일 호환과 패스키 전달 경계", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
    await db.open();
    await db.files.clear();
    useAccountStore.setState({ accounts: [] });
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useSettingsStore.setState({ autoBackupEnabled: false, autoBackupUri: null });
  });

  it("기존 v1 fixture를 그대로 가져온 뒤 평문 저장해도 파일 버전과 계정은 그대로다", async () => {
    const file = legacyVault();
    const loaded = await openImportedDataFile(JSON.stringify(file), "", file.fileName);
    expect(loaded.accounts).toEqual(file.accounts);
    expect(stored()).toEqual(file.accounts);
    await saveStoresToFile();
    const info = await fileTable.getFileInfo(file.fileName);
    expect(info.fileData).toMatchObject({ version: 1, accounts: file.accounts });
  });

  it("외부 평문에 passkeys가 섞여도 가져오기 결과, Store, IndexedDB에서 필드 전체를 버린다", async () => {
    const request = withPasskey();
    const imported = await openImportedDataFile(JSON.stringify(request), "", "plain-in.json");
    const original = legacyVault().accounts;
    expect(imported.accounts).toEqual(original);
    expect(stored()).toEqual(original);
    const record = await fileTable.getFileRecord(imported.fileName);
    expect(record).toMatchObject({ encrypted: false });
    expect(JSON.parse(record!.fileData).accounts).toEqual(original);
    expect(record!.fileData).not.toContain(key.privateKey);
  });

  it("동일 볼트의 평문 SAF 파일은 패스키를 빼고, 암호화 SAF 파일은 복호화해야만 패스키가 나온다", async () => {
    const initial = withPasskey();
    const { encryptedVaultData } = await createEncryptedVault(initial, pin);
    await openImportedDataFile(JSON.stringify(encryptedVaultData), pin, "encrypted-in.json");
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    vi.mocked(KiyoFile.saveFile).mockResolvedValue({ success: true, uri: "content://test/fixture", cancelled: false });
    const plain = await backupDataFile("plain-out");
    expect(plain.accounts).toEqual(legacyVault().accounts);
    const [first] = vi.mocked(KiyoFile.saveFile).mock.calls;
    expect(JSON.parse(first[0].data).accounts).toEqual(legacyVault().accounts);
    expect(first[0].data).not.toContain(key.privateKey);
    expect(stored()).toEqual(initial.accounts);
    await backupDataFile("encrypted-out", exportPassword);
    const [, second] = vi.mocked(KiyoFile.saveFile).mock.calls;
    expect(second[0].data).not.toContain(key.privateKey);
    const envelope: unknown = JSON.parse(second[0].data);
    if (!isEncryptedKiyoExportData(envelope)) throw new Error("missing encrypted export");
    const restored = await decryptExportData(envelope, exportPassword);
    expect(restored.accounts).toEqual(initial.accounts);
  });

  it("패스키를 모르는 v1 편집 형태(객체 펼치기)로 제목만 바꾸고 암호화한 파일을 새 코드가 다시 연다", async () => {
    const initial = withPasskey();
    const { encryptedVaultData, cryptoKey, salt } = await createEncryptedVault(initial, pin);
    const v1 = await decryptData(encryptedVaultData, cryptoKey);
    const olderEdit = (row: Omit<Account, "passkeys">) => ({ ...row, title: "옛 편집기의 제목" });
    const rewritten = await encryptData({ ...v1, accounts: v1.accounts.map(olderEdit) }, cryptoKey, salt);
    await openImportedDataFile(JSON.stringify(rewritten), pin, "edited.json");
    expect(stored()[0]).toEqual({ ...initial.accounts[0], title: "옛 편집기의 제목" });
  });
});
