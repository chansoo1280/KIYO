import { assertCryptoAvailable } from "@/crypto/crypto.utils";

export const MIN_KDF_ITERATIONS = 100_000;
export const MAX_KDF_ITERATIONS = 10_000_000;

export const isAllowedKdfIterations = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= MIN_KDF_ITERATIONS &&
  value <= MAX_KDF_ITERATIONS;

export async function deriveKeyBytes(
  secret: Uint8Array,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  assertCryptoAvailable();
  const material = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(secret),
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

export const importAesGcmKey = (keyBytes: Uint8Array) =>
  crypto.subtle.importKey("raw", new Uint8Array(keyBytes), { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
