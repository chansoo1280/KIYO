import { KiyoBackupSecret } from "@/plugins/kiyobackupsecret";
import { deriveBackupKeyBytes } from "@/crypto/backupEncryption";
import { fromBase64, toBase64 } from "@/crypto/crypto.utils";
import { useSettingsStore } from "@/store/settingsStore";
import { devLog } from "@/utils/devLog";

const PASSWORD_NAME = "autoBackup.password";
const PASSWORD_SET_AT_NAME = "autoBackup.passwordSetAt";
const KEY_PREFIX = "autoBackup.key.";
const keyName = (fileName: string) => `${KEY_PREFIX}${fileName}`;

export interface BackupKey {
  keyBytes: Uint8Array;
  salt: Uint8Array;
}

const keyCache = new Map<string, BackupKey>();

// 참고: docs/specs/auto-backup.md 3장
let secretLock: Promise<unknown> = Promise.resolve();
function withSecretLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = secretLock.then(fn, fn);
  secretLock = run.catch(() => undefined);
  return run;
}

export function clearBackupKeyCache(): void {
  keyCache.clear();
}

export async function getBackupPassword(): Promise<string | null> {
  const { value } = await KiyoBackupSecret.get({ name: PASSWORD_NAME });
  return value;
}

export async function getBackupPasswordSetAt(): Promise<number | null> {
  const { value } = await KiyoBackupSecret.get({ name: PASSWORD_SET_AT_NAME });
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function getBackupKey(fileName: string): Promise<BackupKey | null> {
  const cached = keyCache.get(fileName);
  if (cached) return cached;
  const { value } = await KiyoBackupSecret.get({ name: keyName(fileName) });
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as { key: string; salt: string };
    const backupKey = { keyBytes: fromBase64(parsed.key), salt: fromBase64(parsed.salt) };
    keyCache.set(fileName, backupKey);
    return backupKey;
  } catch {
    return null;
  }
}

export async function hasBackupKey(fileName: string): Promise<boolean> {
  return (await getBackupKey(fileName)) !== null;
}

export async function createBackupKey(
  fileName: string,
  pin: string,
  backupPassword: string,
): Promise<BackupKey | null> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyBytes = await deriveBackupKeyBytes(pin, backupPassword, salt);
  return withSecretLock(async () => {
    if ((await getBackupPassword()) !== backupPassword) {
      devLog.warn("[autoBackup] backup password changed while deriving key; discarded");
      return null;
    }
    await KiyoBackupSecret.set({
      name: keyName(fileName),
      value: JSON.stringify({ key: toBase64(keyBytes), salt: toBase64(salt) }),
    });
    const backupKey = { keyBytes, salt };
    keyCache.set(fileName, backupKey);
    return backupKey;
  });
}

export async function setBackupPassword(
  fileName: string,
  pin: string,
  backupPassword: string,
): Promise<void> {
  await withSecretLock(async () => {
    await KiyoBackupSecret.set({ name: PASSWORD_NAME, value: backupPassword });
    await KiyoBackupSecret.set({ name: PASSWORD_SET_AT_NAME, value: String(Date.now()) });
    await KiyoBackupSecret.removeByPrefix({ prefix: KEY_PREFIX });
    keyCache.clear();
  });
  await createBackupKey(fileName, pin, backupPassword);
}

export async function clearBackupSecrets(): Promise<void> {
  await withSecretLock(async () => {
    await KiyoBackupSecret.removeByPrefix({ prefix: KEY_PREFIX });
    await KiyoBackupSecret.remove({ name: PASSWORD_NAME });
    await KiyoBackupSecret.remove({ name: PASSWORD_SET_AT_NAME });
    keyCache.clear();
  });
}

export async function removeBackupKey(fileName: string): Promise<void> {
  keyCache.delete(fileName);
  await KiyoBackupSecret.remove({ name: keyName(fileName) });
}

export async function ensureBackupKeyWithPin(fileName: string, pin: string): Promise<boolean> {
  try {
    if (!useSettingsStore.getState().autoBackupEnabled) return false;
    if (await hasBackupKey(fileName)) return false;
    const password = await getBackupPassword();
    if (!password) return false;
    return (await createBackupKey(fileName, pin, password)) !== null;
  } catch (error) {
    devLog.warn(
      "[autoBackup] backup key setup failed:",
      error instanceof Error ? error.message : String(error),
    );
    return false;
  }
}

export async function rotateBackupKeyForNewPin(fileName: string, newPin: string): Promise<void> {
  const password = await getBackupPassword();
  if (!password) {
    await removeBackupKey(fileName);
    return;
  }
  await createBackupKey(fileName, newPin, password);
}

export async function moveBackupKey(oldFileName: string, newFileName: string): Promise<void> {
  if (oldFileName === newFileName) return;
  const { value } = await KiyoBackupSecret.get({ name: keyName(oldFileName) });
  const cached = keyCache.get(oldFileName);
  keyCache.delete(oldFileName);
  if (!value) return;
  await KiyoBackupSecret.set({ name: keyName(newFileName), value });
  if (cached) keyCache.set(newFileName, cached);
  await KiyoBackupSecret.remove({ name: keyName(oldFileName) });
}
