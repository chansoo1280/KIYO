import type { KiyoVaultData } from "@/models/vault";
import { assertCryptoAvailable, fromBase64, toBase64 } from "@/crypto/crypto.utils";

export const BACKUP_KDF_ITERATIONS = 600_000;
export const BACKUP_PROTECTION = "pin+backup-password" as const;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface EncryptedKiyoBackupData {
  version: 2;
  encrypted: true;
  protection: typeof BACKUP_PROTECTION;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number };
  salt: string;
  iv: string;
  ciphertext: string;
  passwordSetAt?: number;
}

export const isEncryptedKiyoBackupData = (
  value: unknown,
): value is EncryptedKiyoBackupData => {
  if (!value || typeof value !== "object") return false;
  const file = value as Partial<EncryptedKiyoBackupData>;
  return (
    file.version === 2 &&
    file.encrypted === true &&
    file.protection === BACKUP_PROTECTION &&
    !!file.kdf &&
    file.kdf.name === "PBKDF2" &&
    file.kdf.hash === "SHA-256" &&
    typeof file.kdf.iterations === "number" &&
    typeof file.salt === "string" &&
    typeof file.iv === "string" &&
    typeof file.ciphertext === "string" &&
    (file.passwordSetAt === undefined || typeof file.passwordSetAt === "number")
  );
};

const combineSecrets = (pin: string, backupPassword: string) =>
  encoder.encode(`${pin}\u0000${backupPassword}`);

export async function deriveBackupKeyBytes(
  pin: string,
  backupPassword: string,
  salt: Uint8Array,
  iterations: number = BACKUP_KDF_ITERATIONS,
): Promise<Uint8Array> {
  assertCryptoAvailable();
  const material = await crypto.subtle.importKey(
    "raw",
    combineSecrets(pin, backupPassword),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: new Uint8Array(salt), iterations, hash: "SHA-256" },
    material,
    256,
  );
  return new Uint8Array(bits);
}

const importAesKey = (keyBytes: Uint8Array) =>
  crypto.subtle.importKey("raw", new Uint8Array(keyBytes), { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);

export async function encryptBackupData(
  data: KiyoVaultData,
  keyBytes: Uint8Array,
  salt: Uint8Array,
  iterations: number = BACKUP_KDF_ITERATIONS,
  passwordSetAt?: number | null,
): Promise<EncryptedKiyoBackupData> {
  assertCryptoAvailable();
  const key = await importAesKey(keyBytes);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(data)),
  );
  return {
    version: 2,
    encrypted: true,
    protection: BACKUP_PROTECTION,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations },
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
    ...(typeof passwordSetAt === "number" ? { passwordSetAt } : {}),
  };
}

export async function decryptBackupData(
  file: EncryptedKiyoBackupData,
  pin: string,
  backupPassword: string,
): Promise<KiyoVaultData> {
  assertCryptoAvailable();
  const keyBytes = await deriveBackupKeyBytes(
    pin,
    backupPassword,
    fromBase64(file.salt),
    file.kdf.iterations,
  );
  const key = await importAesKey(keyBytes);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(file.iv) },
    key,
    fromBase64(file.ciphertext),
  );
  return JSON.parse(decoder.decode(plain)) as KiyoVaultData;
}
