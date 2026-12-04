import type { KiyoVaultData } from "@/models/vault";
import { assertCryptoAvailable, fromBase64, toBase64 } from "@/crypto/crypto.utils";
import { deriveKeyBytes, importAesGcmKey, isAllowedKdfIterations } from "@/crypto/kdf";
import { MAX_PIN_LENGTH } from "@/crypto/pinStrength";

export const EXPORT_KDF_ITERATIONS = 600_000;
export const EXPORT_PASSWORD_MIN_LENGTH = 12;
export const EXPORT_PASSWORD_MAX_LENGTH = MAX_PIN_LENGTH;
export const EXPORT_PROTECTION = "export-password" as const;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface EncryptedKiyoExportData {
  version: 3;
  encrypted: true;
  protection: typeof EXPORT_PROTECTION;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number };
  salt: string;
  iv: string;
  ciphertext: string;
}

export const isValidExportPassword = (password: string): boolean =>
  password.length >= EXPORT_PASSWORD_MIN_LENGTH && password.length <= EXPORT_PASSWORD_MAX_LENGTH;

export const isEncryptedKiyoExportData = (
  value: unknown,
): value is EncryptedKiyoExportData => {
  if (!value || typeof value !== "object") return false;
  const file = value as Partial<EncryptedKiyoExportData>;
  return (
    file.version === 3 &&
    file.encrypted === true &&
    file.protection === EXPORT_PROTECTION &&
    !!file.kdf &&
    file.kdf.name === "PBKDF2" &&
    file.kdf.hash === "SHA-256" &&
    isAllowedKdfIterations(file.kdf.iterations) &&
    typeof file.salt === "string" &&
    typeof file.iv === "string" &&
    typeof file.ciphertext === "string"
  );
};

export async function encryptExportData(
  data: KiyoVaultData,
  password: string,
  iterations: number = EXPORT_KDF_ITERATIONS,
): Promise<EncryptedKiyoExportData> {
  assertCryptoAvailable();
  if (!isValidExportPassword(password)) {
    throw new RangeError("export password length out of range");
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await importAesGcmKey(await deriveKeyBytes(encoder.encode(password), salt, iterations));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(data)),
  );
  return {
    version: 3,
    encrypted: true,
    protection: EXPORT_PROTECTION,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations },
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptExportData(
  file: EncryptedKiyoExportData,
  password: string,
): Promise<KiyoVaultData> {
  assertCryptoAvailable();
  const keyBytes = await deriveKeyBytes(
    encoder.encode(password),
    fromBase64(file.salt),
    file.kdf.iterations,
  );
  const key = await importAesGcmKey(keyBytes);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(file.iv) },
    key,
    fromBase64(file.ciphertext),
  );
  return JSON.parse(decoder.decode(plain)) as KiyoVaultData;
}
