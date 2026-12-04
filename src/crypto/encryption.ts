import type { KiyoVaultData } from "@/models/vault";
import { fromBase64, toBase64, assertCryptoAvailable } from "@/crypto/crypto.utils";

type CryptoKey = globalThis.CryptoKey;
type KeyUsage = globalThis.KeyUsage;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface EncryptedKiyoVaultData {
  version: 1;
  encrypted: true;
  salt: string;
  iv: string;
  ciphertext: string;
}

export const isEncryptedKiyoVaultData = (
  value: unknown,
): value is EncryptedKiyoVaultData => {
  if (!value || typeof value !== "object") return false;

  const file = value as Partial<EncryptedKiyoVaultData>;

  return (
    file.version === 1 &&
    file.encrypted === true &&
    typeof file.salt === "string" &&
    typeof file.iv === "string" &&
    typeof file.ciphertext === "string"
  );
};

export async function createCryptoKey(pin: string, salt?: Uint8Array) {
  assertCryptoAvailable();

  const keySalt = salt ?? crypto.getRandomValues(new Uint8Array(16));

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: new Uint8Array(keySalt),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    {
      name: "AES-GCM",
      length: 256,
    },
    true,
    ["encrypt", "decrypt"],
  );

  return {
    key,
    salt: keySalt,
  };
}

export const encryptData = async (
  data: KiyoVaultData,
  key: CryptoKey,
  salt: Uint8Array,
): Promise<EncryptedKiyoVaultData> => {
  assertCryptoAvailable();

  const iv = crypto.getRandomValues(new Uint8Array(12));

  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
    },
    key,
    encoder.encode(JSON.stringify(data)),
  );

  return {
    version: 1,
    encrypted: true,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
  };
};

export const decryptData = async (
  encrypted: EncryptedKiyoVaultData,
  key: CryptoKey,
): Promise<KiyoVaultData> => {
  assertCryptoAvailable();

  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(encrypted.iv),
    },
    key,
    fromBase64(encrypted.ciphertext),
  );

  return JSON.parse(decoder.decode(decrypted)) as KiyoVaultData;
};

export const verifyPin = async (
  data: KiyoVaultData | EncryptedKiyoVaultData,
  pin: string,
): Promise<boolean> => {
  if (!isEncryptedKiyoVaultData(data)) {
    throw new Error("데이터가 암호화되어 있지 않습니다.");
  }

  try {
    const { key } = await createCryptoKey(pin, fromBase64(data.salt));

    await decryptData(data, key);

    return true;
  } catch {
    return false;
  }
};

export const importKey = async (
  keyData: Uint8Array,
  algorithm: string,
  usages: KeyUsage[]
): Promise<CryptoKey> => {
  assertCryptoAvailable();
  return crypto.subtle.importKey("raw", keyData.buffer as ArrayBuffer, { name: algorithm }, true, usages);
};

export const exportKey = async (key: CryptoKey): Promise<Uint8Array> => {
  assertCryptoAvailable();
  const exported = await crypto.subtle.exportKey("raw", key);
  return new Uint8Array(exported as ArrayBuffer);
};
