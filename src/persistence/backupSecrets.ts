import { KiyoBackupSecret } from "@/plugins/kiyobackupsecret";
import { deriveBackupKeyBytes } from "@/crypto/backupEncryption";
import { fromBase64, toBase64 } from "@/crypto/crypto.utils";
import { useSettingsStore } from "@/store/settingsStore";

/**
 * 자동백업 비밀번호와 볼트별 자동백업 키 관리.
 *
 * - 자동백업 비밀번호는 하나(전역)이고, 키는 볼트마다 다르다(PIN + 비밀번호 + 볼트별 salt).
 * - 둘 다 Android Keystore로 감싸 저장한다(KiyoBackupSecret 플러그인).
 * - 자동저장은 백그라운드에서 일어나므로 키 바이트를 저장해 두고, 매번 PIN/비밀번호를 묻지 않는다.
 * - 생체인증으로 잠금 해제한 볼트는 PIN을 모르므로 키를 만들 수 없다.
 *   그 경우 다음 PIN 잠금 해제 때 만들거나, 설정에서 PIN을 입력해 만든다.
 */

const PASSWORD_NAME = "autoBackup.password";
const KEY_PREFIX = "autoBackup.key.";
const keyName = (fileName: string) => `${KEY_PREFIX}${fileName}`;

export interface BackupKey {
  keyBytes: Uint8Array;
  salt: Uint8Array;
}

// 자동저장마다 Keystore를 거치지 않도록 열린 세션 동안만 메모리에 둔다. 잠금 시 비운다.
const keyCache = new Map<string, BackupKey>();

export function clearBackupKeyCache(): void {
  keyCache.clear();
}

export async function getBackupPassword(): Promise<string | null> {
  const { value } = await KiyoBackupSecret.get({ name: PASSWORD_NAME });
  return value;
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

/** PIN + 자동백업 비밀번호로 이 볼트의 자동백업 키를 새로 만들어 저장한다 (60만 회 PBKDF2). */
export async function createBackupKey(
  fileName: string,
  pin: string,
  backupPassword: string,
): Promise<BackupKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyBytes = await deriveBackupKeyBytes(pin, backupPassword, salt);
  await KiyoBackupSecret.set({
    name: keyName(fileName),
    value: JSON.stringify({ key: toBase64(keyBytes), salt: toBase64(salt) }),
  });
  const backupKey = { keyBytes, salt };
  keyCache.set(fileName, backupKey);
  return backupKey;
}

/**
 * 자동백업 비밀번호를 설정(또는 변경)하고 현재 볼트의 키를 만든다.
 * 다른 볼트의 키는 옛 비밀번호로 만든 것이므로 지운다(다음 PIN 잠금 해제 때 다시 만든다).
 */
export async function setBackupPassword(
  fileName: string,
  pin: string,
  backupPassword: string,
): Promise<void> {
  await KiyoBackupSecret.removeByPrefix({ prefix: KEY_PREFIX });
  keyCache.clear();
  await KiyoBackupSecret.set({ name: PASSWORD_NAME, value: backupPassword });
  await createBackupKey(fileName, pin, backupPassword);
}

/** 자동백업을 끌 때: 비밀번호와 모든 볼트의 키를 지운다. */
export async function clearBackupSecrets(): Promise<void> {
  await KiyoBackupSecret.removeByPrefix({ prefix: KEY_PREFIX });
  await KiyoBackupSecret.remove({ name: PASSWORD_NAME });
  keyCache.clear();
}

export async function removeBackupKey(fileName: string): Promise<void> {
  keyCache.delete(fileName);
  await KiyoBackupSecret.remove({ name: keyName(fileName) });
}

/**
 * PIN으로 잠금 해제했을 때: 자동백업이 켜져 있고 이 볼트의 키가 없으면 만든다.
 * 실패해도 잠금 해제는 계속 진행한다.
 */
export async function ensureBackupKeyWithPin(fileName: string, pin: string): Promise<void> {
  try {
    if (!useSettingsStore.getState().autoBackupEnabled) return;
    if (await hasBackupKey(fileName)) return;
    const password = await getBackupPassword();
    if (!password) return;
    await createBackupKey(fileName, pin, password);
  } catch (error) {
    console.warn(
      "[autoBackup] backup key setup failed:",
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** PIN을 바꿨을 때: 이 볼트의 자동백업 키를 새 PIN으로 다시 만든다. */
export async function rotateBackupKeyForNewPin(fileName: string, newPin: string): Promise<void> {
  const password = await getBackupPassword();
  if (!password) {
    await removeBackupKey(fileName);
    return;
  }
  await createBackupKey(fileName, newPin, password);
}

/**
 * 볼트 이름을 바꿨을 때: 이 볼트의 자동백업 키를 새 이름으로 옮긴다.
 * 키는 PIN + 비밀번호 + salt로 만든 것이라 이름과 무관하므로 PIN 없이 그대로 옮길 수 있다.
 * 옛 키가 없으면 아무것도 하지 않는다(다음 PIN 잠금 해제 때 ensureBackupKeyWithPin이 만든다).
 */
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
