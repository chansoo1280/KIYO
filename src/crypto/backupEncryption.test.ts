import { describe, it, expect } from "vitest";
import {
  BACKUP_KDF_ITERATIONS,
  decryptBackupData,
  deriveBackupKeyBytes,
  encryptBackupData,
  isEncryptedKiyoBackupData,
} from "./backupEncryption";
import type { KiyoVaultData } from "@/models/vault";

const TEST_ITERATIONS = 1000;

const vault: KiyoVaultData = {
  version: 1,
  fileName: "test.json",
  updatedAt: 1,
  accounts: [],
  templates: [],
  metadata: [],
} as unknown as KiyoVaultData;

describe("backupEncryption", () => {
  it("기본 반복 횟수는 60만 회", () => {
    expect(BACKUP_KDF_ITERATIONS).toBe(600_000);
  });

  it("PIN + 비밀번호로 암호화하고 같은 값으로 복호화한다", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveBackupKeyBytes("1234", "backup-pw", salt, TEST_ITERATIONS);
    const file = await encryptBackupData(vault, key, salt, TEST_ITERATIONS);

    expect(file.version).toBe(2);
    expect(file.kdf.iterations).toBe(TEST_ITERATIONS);
    expect(await decryptBackupData(file, "1234", "backup-pw")).toEqual(vault);
  });

  it("PIN이나 비밀번호가 하나라도 틀리면 실패한다", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveBackupKeyBytes("1234", "backup-pw", salt, TEST_ITERATIONS);
    const file = await encryptBackupData(vault, key, salt, TEST_ITERATIONS);

    await expect(decryptBackupData(file, "1235", "backup-pw")).rejects.toThrow();
    await expect(decryptBackupData(file, "1234", "backup-px")).rejects.toThrow();
  });

  it("PIN과 비밀번호의 경계를 구분한다 ('12'+'34pw' ≠ '1234'+'pw')", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const a = await deriveBackupKeyBytes("12", "34pw", salt, TEST_ITERATIONS);
    const b = await deriveBackupKeyBytes("1234", "pw", salt, TEST_ITERATIONS);
    expect(a).not.toEqual(b);
  });

  it("v1 볼트 파일은 자동백업 파일로 인식하지 않는다", () => {
    expect(
      isEncryptedKiyoBackupData({ version: 1, encrypted: true, salt: "", iv: "", ciphertext: "" }),
    ).toBe(false);
  });

  describe("isEncryptedKiyoBackupData 거부 조건", () => {
    const valid = {
      version: 2,
      encrypted: true,
      protection: "pin+backup-password",
      kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600_000 },
      salt: "s",
      iv: "i",
      ciphertext: "c",
    };

    it("올바른 형식은 받아들인다", () => {
      expect(isEncryptedKiyoBackupData(valid)).toBe(true);
      expect(isEncryptedKiyoBackupData({ ...valid, passwordSetAt: 5 })).toBe(true);
    });

    it.each([
      ["null", null],
      ["문자열", "backup"],
      ["version", { ...valid, version: 3 }],
      ["encrypted", { ...valid, encrypted: false }],
      ["protection", { ...valid, protection: "pin" }],
      ["kdf 없음", { ...valid, kdf: undefined }],
      ["kdf.name", { ...valid, kdf: { ...valid.kdf, name: "scrypt" } }],
      ["kdf.hash", { ...valid, kdf: { ...valid.kdf, hash: "SHA-1" } }],
      ["kdf.iterations", { ...valid, kdf: { ...valid.kdf, iterations: "600000" } }],
      ["kdf.iterations 하한 미만", { ...valid, kdf: { ...valid.kdf, iterations: 99_999 } }],
      ["kdf.iterations 상한 초과", { ...valid, kdf: { ...valid.kdf, iterations: 10_000_001 } }],
      ["salt", { ...valid, salt: 1 }],
      ["iv", { ...valid, iv: 1 }],
      ["ciphertext", { ...valid, ciphertext: 1 }],
      ["passwordSetAt", { ...valid, passwordSetAt: "5" }],
      ["passwordSetAt null", { ...valid, passwordSetAt: null }],
    ])("%s가 틀리면 false", (_, value) => {
      expect(isEncryptedKiyoBackupData(value)).toBe(false);
    });
  });

  describe("passwordSetAt", () => {
    it("숫자면 파일에 넣는다", async () => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await deriveBackupKeyBytes("1234", "pw", salt, TEST_ITERATIONS);
      const file = await encryptBackupData(vault, key, salt, BACKUP_KDF_ITERATIONS, 42);
      expect(file.passwordSetAt).toBe(42);
      expect(isEncryptedKiyoBackupData(file)).toBe(true);
    });

    it("null이면 빼서 복원 가드를 통과하게 한다", async () => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await deriveBackupKeyBytes("1234", "pw", salt, TEST_ITERATIONS);
      const file = await encryptBackupData(vault, key, salt, BACKUP_KDF_ITERATIONS, null);
      expect("passwordSetAt" in file).toBe(false);
      expect(isEncryptedKiyoBackupData(file)).toBe(true);
    });
  });
});
