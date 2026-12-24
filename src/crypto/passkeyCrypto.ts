import { fromBase64, toBase64Url } from "./crypto.utils";

const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGNATURE = { name: "ECDSA", hash: "SHA-256" } as const;

export interface PasskeyPublicCoordinates {
  x: string;
  y: string;
}

const decode = (encoded: string, max: number) => {
  if (!encoded || encoded.length > Math.ceil((max * 4) / 3) || !/^[A-Za-z0-9_-]+$/.test(encoded)) {
    throw new Error("INVALID_PASSKEY_INPUT");
  }
  const bytes = fromBase64(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  if (toBase64Url(bytes) !== encoded) throw new Error("INVALID_PASSKEY_INPUT");
  return bytes;
};

export async function generatePasskeyMaterial(): Promise<{
  id: string;
  publicKey: PasskeyPublicCoordinates;
  privateKey: string;
}> {
  const key = await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", key.publicKey));
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("INVALID_PASSKEY_KEY");
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", key.privateKey));
  try {
    return {
      id: toBase64Url(crypto.getRandomValues(new Uint8Array(32))),
      publicKey: { x: toBase64Url(pub.subarray(1, 33)), y: toBase64Url(pub.subarray(33)) },
      privateKey: toBase64Url(pkcs8),
    };
  } finally {
    pkcs8.fill(0);
  }
}

function derInteger(bytes: Uint8Array): Uint8Array {
  let start = 0;
  while (start + 1 < bytes.length && bytes[start] === 0) start++;
  const value = bytes.subarray(start);
  const pad = value[0] >= 0x80 ? 1 : 0;
  return Uint8Array.of(2, value.length + pad, ...(pad ? [0] : []), ...value);
}

export async function signPasskeyAssertion(
  passkey: { rpId: string; privateKey: string },
  rpId: string,
  signatureBase: string,
): Promise<string> {
  if (!rpId || passkey.rpId !== rpId) throw new Error("PASSKEY_SITE_MISMATCH");
  const data = decode(signatureBase, 69);
  // 참고: docs/specs/018-passkey/plan.md "사이트에 보내는 값"
  if (data.length !== 69 || data[32] !== 0x0d || data.subarray(33, 37).some((n) => n !== 0)) {
    throw new Error("INVALID_PASSKEY_INPUT");
  }
  const rpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rpId)));
  if (!rpHash.every((n, i) => n === data[i])) throw new Error("PASSKEY_SITE_MISMATCH");
  const pkcs8 = decode(passkey.privateKey, 512);
  try {
    const key = await crypto.subtle.importKey("pkcs8", pkcs8, ALGORITHM, false, ["sign"]);
    const raw = new Uint8Array(await crypto.subtle.sign(SIGNATURE, key, data));
    if (raw.length !== 64) throw new Error("INVALID_PASSKEY_SIGNATURE");
    const r = derInteger(raw.subarray(0, 32));
    const s = derInteger(raw.subarray(32));
    return toBase64Url(Uint8Array.of(0x30, r.length + s.length, ...r, ...s));
  } finally {
    pkcs8.fill(0);
  }
}
