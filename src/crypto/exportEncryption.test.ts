import { describe, it, expect } from "vitest";
import {
  EXPORT_KDF_ITERATIONS,
  EXPORT_PASSWORD_MAX_LENGTH,
  EXPORT_PASSWORD_MIN_LENGTH,
  decryptExportData,
  encryptExportData,
  isEncryptedKiyoExportData,
  isValidExportPassword,
} from "./exportEncryption";
import { fromBase64 } from "./crypto.utils";
import type { KiyoVaultData } from "@/models/vault";

const TEST_ITERATIONS = 1000;
const PASSWORD = "correct horse";

const vault = {
  version: 1,
  fileName: "test.json",
  updatedAt: 1,
  accounts: [],
  templates: [],
  metadata: [],
} as unknown as KiyoVaultData;

describe("exportEncryption", () => {
  it("기본값: 60만 회, 비밀번호 12~20자", () => {
    expect(EXPORT_KDF_ITERATIONS).toBe(600_000);
    expect(EXPORT_PASSWORD_MIN_LENGTH).toBe(12);
    expect(EXPORT_PASSWORD_MAX_LENGTH).toBe(20);
  });

  it("비밀번호 길이 경계", () => {
    expect(isValidExportPassword("a".repeat(11))).toBe(false);
    expect(isValidExportPassword("a".repeat(12))).toBe(true);
    expect(isValidExportPassword("a".repeat(20))).toBe(true);
    expect(isValidExportPassword("a".repeat(21))).toBe(false);
  });

  it("같은 비밀번호로 왕복한다", async () => {
    const file = await encryptExportData(vault, PASSWORD, TEST_ITERATIONS);
    expect(await decryptExportData(file, PASSWORD)).toEqual(vault);
  });

  it("틀린 비밀번호와 앞뒤 공백이 다른 비밀번호는 실패한다", async () => {
    const file = await encryptExportData(vault, PASSWORD, TEST_ITERATIONS);
    await expect(decryptExportData(file, "correct horsE")).rejects.toThrow();
    await expect(decryptExportData(file, ` ${PASSWORD}`)).rejects.toThrow();
  });

  it("짧은 비밀번호로는 만들지 않는다", async () => {
    await expect(encryptExportData(vault, "short", TEST_ITERATIONS)).rejects.toThrow(RangeError);
  });

  it("파일에 v3 형식과 KDF 정보를 적고, salt 16바이트·IV 12바이트를 매번 새로 만든다", async () => {
    const a = await encryptExportData(vault, PASSWORD, TEST_ITERATIONS);
    const b = await encryptExportData(vault, PASSWORD, TEST_ITERATIONS);
    expect(a).toMatchObject({
      version: 3,
      encrypted: true,
      protection: "export-password",
      kdf: { name: "PBKDF2", hash: "SHA-256", iterations: TEST_ITERATIONS },
    });
    expect(fromBase64(a.salt)).toHaveLength(16);
    expect(fromBase64(a.iv)).toHaveLength(12);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
  });

  it("기본 반복 횟수로 만든 파일은 v3 파일로 인식된다", async () => {
    const file = await encryptExportData(vault, PASSWORD);
    expect(file.kdf.iterations).toBe(600_000);
    expect(isEncryptedKiyoExportData(file)).toBe(true);
  });

  describe("isEncryptedKiyoExportData 거부 조건", () => {
    const valid = {
      version: 3,
      encrypted: true,
      protection: "export-password",
      kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600_000 },
      salt: "s",
      iv: "i",
      ciphertext: "c",
    };

    it("올바른 형식은 받아들인다", () => {
      expect(isEncryptedKiyoExportData(valid)).toBe(true);
    });

    it.each([
      ["null", null],
      ["v1 암호화", { version: 1, encrypted: true, salt: "s", iv: "i", ciphertext: "c" }],
      ["v2 자동백업", { ...valid, version: 2, protection: "pin+backup-password" }],
      ["protection", { ...valid, protection: "pin" }],
      ["kdf 없음", { ...valid, kdf: undefined }],
      ["kdf.name", { ...valid, kdf: { ...valid.kdf, name: "scrypt" } }],
      ["kdf.hash", { ...valid, kdf: { ...valid.kdf, hash: "SHA-1" } }],
      ["반복 횟수 하한 미만", { ...valid, kdf: { ...valid.kdf, iterations: 1 } }],
      ["반복 횟수 상한 초과", { ...valid, kdf: { ...valid.kdf, iterations: 1e9 } }],
      ["salt", { ...valid, salt: 1 }],
      ["iv", { ...valid, iv: 1 }],
      ["ciphertext", { ...valid, ciphertext: 1 }],
    ])("%s → false", (_, value) => {
      expect(isEncryptedKiyoExportData(value)).toBe(false);
    });
  });
});
