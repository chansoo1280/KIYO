import {
  createCryptoKey,
  decryptData,
  encryptData,
  type EncryptedKiyoVaultData,
} from "@/crypto/encryption";
import type { KiyoVaultData } from "@/models/vault";
import {
  FileStorageError,
  FileStorageErrorCode,
} from "@/database/fileStorage.error";

export const isKiyoFile = (value: unknown): value is KiyoVaultData => {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    data.version === 1 &&
    typeof data.fileName === "string" &&
    typeof data.updatedAt === "number" &&
    Array.isArray(data.accounts) &&
    Array.isArray(data.templates) &&
    Array.isArray(data.metadata)
  );
};

export const createEncryptedVault = async (
  vaultData: KiyoVaultData,
  pin: string
): Promise<{
  encryptedVaultData: EncryptedKiyoVaultData;
  cryptoKey: CryptoKey;
  salt: Uint8Array;
}> => {
  const { key, salt } = await createCryptoKey(pin);
  const encryptedVaultData = await encryptData(vaultData, key, salt);
  return { encryptedVaultData, cryptoKey: key, salt };
};

export const decryptVaultData = async (
  encryptedData: EncryptedKiyoVaultData,
  pin: string,
  salt: Uint8Array
): Promise<{
  decryptedVaultData: KiyoVaultData;
  cryptoKey: CryptoKey;
}> => {
  try {
    const { key } = await createCryptoKey(pin, salt);
    const decryptedVaultData = await decryptData(encryptedData, key);
    return { decryptedVaultData, cryptoKey: key };
  } catch (cryptoError) {
    throw FileStorageError.create(
      FileStorageErrorCode.PIN_MISMATCH,
      "PIN 불일치",
      { operation: "decryptVaultData", originalError: cryptoError instanceof Error ? cryptoError : undefined }
    );
  }
};
