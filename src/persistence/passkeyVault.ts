import { decryptData, encryptData } from "@/crypto/encryption";
import { fileTable } from "@/database/fileTable";
import { preparePasskeyAccount, type AccountPasskey } from "@/models/passkey";
import { findSaveMatches, loginTemplateIdOf } from "@/models/autofillSaveRequest";
import type { Account } from "@/models/account";
import type { KiyoVaultData } from "@/models/vault";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { recordError } from "@/errorLog";
import { buildSnapshotFromStores, scheduleVaultBackup } from "./vaultPersistence";
import { vaultEpoch, vaultRequestSignal, withVaultWrite } from "./vaultWriteQueue";

export interface PasskeyCommit {
  fileName: string;
  cryptoKey: CryptoKey;
  passkey: AccountPasskey;
  isValid: () => boolean;
  deliver: (signal: AbortSignal) => Promise<boolean>;
}

class PasskeyVaultError extends Error {}

function failure(code: string): PasskeyVaultError {
  return new PasskeyVaultError(code);
}

function activeKey(fileName: string, key: CryptoKey, epoch: number) {
  const session = useSessionStore.getState();
  if (!key || !session.initialized || session.activeFileName !== fileName ||
      session.cryptoKey !== key || !session.salt || vaultEpoch() !== epoch) {
    throw failure("PASSKEY_VAULT_UNAVAILABLE");
  }
  return session.salt;
}

function restoreAccounts(current: Account[], account: Account, created: boolean, id: string): Account[] {
  return current.flatMap((entry) => {
    if (entry.id !== account.id || !entry.passkeys?.some((p) => p.id === id)) return [entry];
    if (created && entry === account) return [];
    const { passkeys, ...rest } = entry;
    const remaining = passkeys.filter((p) => p.id !== id);
    return [remaining.length ? { ...rest, passkeys: remaining } : rest];
  });
}

async function rewrite(snapshot: KiyoVaultData, key: CryptoKey, salt: Uint8Array): Promise<void> {
  await fileTable.upsertFileRecord(snapshot.fileName, await encryptData(snapshot, key, salt));
}

async function restore(snapshot: KiyoVaultData, key: CryptoKey, salt: Uint8Array): Promise<void> {
  try {
    await rewrite(snapshot, key, salt);
  } catch {
    const error = failure("PASSKEY_ROLLBACK_FAILED");
    useUnsavedChangesStore.getState().markSaveFailed("볼트 변경을 저장하지 못했습니다.");
    recordError(error, "vault-save");
    throw error;
  }
}

export async function commitPasskey(request: PasskeyCommit): Promise<void> {
  const signal = vaultRequestSignal();
  const { fileName, cryptoKey: key } = request;
  const passkey = { ...request.passkey };
  const epoch = vaultEpoch();
  const check = () => {
    if (!request.isValid()) throw failure("PASSKEY_REQUEST_EXPIRED");
    return activeKey(fileName, key, epoch);
  };
  await withVaultWrite(async (write) => {
    const salt = check();
    const file = await fileTable.getFileInfo(fileName);
    if (!file.encrypted || file.activeFileName !== fileName) throw failure("PASSKEY_PIN_REQUIRED");
    check();
    const before = buildSnapshotFromStores(fileName);
    if (before.accounts.some((a) => a.passkeys?.some((p) => p.id === passkey.id))) {
      throw failure("PASSKEY_ALREADY_EXISTS");
    }
    const { account, created, release } = preparePasskeyAccount(before.accounts, passkey, loginTemplateIdOf(before.templates));
    const attach = (accounts: Account[]): Account[] => {
      if (created) {
        if (accounts.some((a) => a.id === account.id)) throw failure("PASSKEY_TARGET_CHANGED");
        return [account, ...accounts];
      }
      const current = accounts.find((a) => a.id === account.id);
      if (!current || current.createdAt !== account.createdAt ||
          !findSaveMatches([current], { username: passkey.userName, webDomain: passkey.rpId,
            password: "", packageName: null, appName: passkey.rpName }).sameUsername.length) {
        throw failure("PASSKEY_TARGET_CHANGED");
      }
      return accounts.map((a) => a.id === account.id
        ? { ...a, passkeys: [...(a.passkeys ?? []), passkey] } : a);
    };
    let attempted = false;
    let published = false;
    try {
      const candidate = { ...before, accounts: attach(before.accounts) };
      const encrypted = await encryptData(candidate, key, salt);
      check();
      attempted = true;
      await fileTable.upsertFileRecord(fileName, encrypted);
      const read = await fileTable.getFileInfo(fileName);
      if (!read.encrypted || read.activeFileName !== fileName) throw failure("PASSKEY_VERIFY_FAILED");
      const decoded = await decryptData(read.fileData, key);
      const stored = decoded.accounts.find((a) => a.id === account.id)?.passkeys;
      if (!stored?.some((p) => p.id === passkey.id && p.privateKey === passkey.privateKey)) {
        throw failure("PASSKEY_VERIFY_FAILED");
      }
      check();
      useAccountStore.setState((s) => ({ accounts: attach(s.accounts) }));
      published = true;
      check();
      if (!await request.deliver(signal)) throw failure("PASSKEY_RESPONSE_REJECTED");
      scheduleVaultBackup(write, fileName, candidate);
    } catch (error) {
      const current = useSessionStore.getState();
      const same = current.activeFileName === fileName && current.cryptoKey === key && current.initialized;
      if (same && published) {
        useAccountStore.setState((s) => ({ accounts: restoreAccounts(s.accounts, account, created, passkey.id) }));
      }
      if (attempted) await restore(same ? buildSnapshotFromStores(fileName) : before, key, salt);
      throw error instanceof PasskeyVaultError ? error : failure("PASSKEY_NOT_SAVED");
    } finally {
      release();
    }
  }, false);
}

export async function removePasskey(fileName: string, accountId: number, credentialId: string): Promise<void> {
  const key = useSessionStore.getState().cryptoKey;
  const epoch = vaultEpoch();
  if (!key) throw failure("PASSKEY_VAULT_UNAVAILABLE");
  await withVaultWrite(async (write) => {
    const salt = activeKey(fileName, key, epoch);
    const before = buildSnapshotFromStores(fileName);
    const target = before.accounts.find((a) => a.id === accountId);
    if (!target?.passkeys?.some((p) => p.id === credentialId)) throw failure("PASSKEY_NOT_FOUND");
    const strip = (accounts: Account[]) => restoreAccounts(accounts, target, false, credentialId);
    const candidate = { ...before, accounts: strip(before.accounts) };
    const record = await fileTable.getFileInfo(fileName);
    if (!record.encrypted) throw failure("PASSKEY_PIN_REQUIRED");
    try {
      activeKey(fileName, key, epoch);
      await rewrite(candidate, key, salt);
      const read = await fileTable.getFileInfo(fileName);
      if (!read.encrypted) throw failure("PASSKEY_VERIFY_FAILED");
      const decoded = await decryptData(read.fileData, key);
      if (decoded.accounts.some((a) => a.passkeys?.some((p) => p.id === credentialId))) {
        throw failure("PASSKEY_VERIFY_FAILED");
      }
      activeKey(fileName, key, epoch);
    } catch {
      await restore(before, key, salt);
      throw failure("PASSKEY_NOT_REMOVED");
    }
    useAccountStore.setState((s) => ({ accounts: strip(s.accounts) }));
    scheduleVaultBackup(write, fileName, candidate);
  });
}
