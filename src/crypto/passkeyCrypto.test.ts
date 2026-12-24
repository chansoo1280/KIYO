import { createHash, createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generatePasskeyMaterial, signPasskeyAssertion } from "./passkeyCrypto";

const rp = "example.test";
const base = (site = rp) => Buffer.concat([
  createHash("sha256").update(site).digest(), Buffer.from([0x0d, 0, 0, 0, 0]),
  Buffer.alloc(32, 0x37),
]);

describe("passkey Web Crypto interoperability", () => {
  it("makes distinct 32-byte IDs and portable PKCS8 keys; a fresh import signs a WebAuthn assertion verifiable with public coordinates", async () => {
    const key = await generatePasskeyMaterial();
    const other = await generatePasskeyMaterial();
    expect(Buffer.from(key.id, "base64url")).toHaveLength(32);
    expect(key.id).not.toBe(other.id);
    expect(key.publicKey).not.toEqual(other.publicKey);
    const pub = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", ...key.publicKey } });
    const restored = JSON.parse(JSON.stringify({ rpId: rp, privateKey: key.privateKey }));
    const data = base();
    const signature = await signPasskeyAssertion(restored, rp, data.toString("base64url"));
    expect(verify("sha256", data, pub, Buffer.from(signature, "base64url"))).toBe(true);
    data[68] ^= 1;
    expect(verify("sha256", data, pub, Buffer.from(signature, "base64url"))).toBe(false);
  });

  it("rejects another site's key or signature base before importing private material", async () => {
    const key = { rpId: rp, privateKey: "not-used" };
    await expect(signPasskeyAssertion(key, "other.test", base().toString("base64url"))).rejects.toThrow("PASSKEY_SITE_MISMATCH");
    await expect(signPasskeyAssertion(key, rp, base("other.test").toString("base64url"))).rejects.toThrow("PASSKEY_SITE_MISMATCH");
  });

  it("rejects unsupported flags, nonzero counters, truncated or noncanonical data", async () => {
    const key = { rpId: rp, privateKey: "not-used" };
    for (const i of [32, 35]) {
      const data = base();
      data[i] ^= 1;
      await expect(signPasskeyAssertion(key, rp, data.toString("base64url"))).rejects.toThrow("INVALID_PASSKEY_INPUT");
    }
    for (const encoded of ["", "a+==", base().subarray(1).toString("base64url"), base().toString("base64url") + "="]) {
      await expect(signPasskeyAssertion(key, rp, encoded)).rejects.toThrow("INVALID_PASSKEY_INPUT");
    }
  });
});
