import { describe, it, expect } from "vitest";
import {
  BACKUP_KDF_ITERATIONS,
  decryptBackupData,
  deriveBackupKeyBytes,
  encryptBackupData,
  isEncryptedKiyoBackupData,
} from "./backupEncryption";
import type { KiyoVaultData } from "@/models/vault";

// 테스트 속도를 위해 반복 횟수를 낮춘다. 실제 값은 파일에 기록된 값을 따른다.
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

    expect(isEncryptedKiyoBackupData(file)).toBe(true);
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
});
