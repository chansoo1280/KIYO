import { devLog } from "@/utils/devLog";

export const isCryptoAvailable = (): boolean => {
  return (
    typeof crypto !== "undefined" &&
    typeof crypto.subtle !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  );
};

export const assertCryptoAvailable = (): void => {
  if (!isCryptoAvailable()) {
    throw new CryptoUnavailableError(
      "Web Crypto API를 사용할 수 없는 환경입니다. HTTPS 또는 localhost로 접속해 주십시오.",
    );
  }
};

export class CryptoUnavailableError extends Error {
  readonly code = "CRYPTO_UNAVAILABLE" as const;
  constructor(message: string) {
    super(message);
    this.name = "CryptoUnavailableError";
  }
}

export const toBase64 = (bytes: Uint8Array) => {
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64;
  if (typeof native === "function") return native.call(bytes);

  let binary = "";

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
};

export const fromBase64 = (base64: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(base64);

  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
};
export const exportCryptoKey = async (
  cryptoKey: CryptoKey,
): Promise<string> => {
  try {
    const rawKey = await crypto.subtle.exportKey("raw", cryptoKey);

    return toBase64(new Uint8Array(rawKey));
  } catch (error) {
    devLog.error("CryptoKey export failed:", error instanceof Error ? error.message : String(error), error);
    throw error;
  }
};

export const toBase64Url = (bytes: Uint8Array): string => {
  const base64 = toBase64(bytes);
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
};
