import type { KiyoVaultData, FileMetadata } from "@/models/vault";
import type { EncryptedKiyoVaultData } from "@/crypto/encryption";
import type { FileRecord } from "@/database/db";
import { createTestAccounts } from "@/test/fixtures/accountFixtures";
import { createTestTemplates } from "@/test/fixtures/templateFixtures";

export const getDefaultMetadata = (): FileMetadata[] => [{
  id: 1,
  version: "1.0.0",
  createdAt: Date.now(),
}];

export const createTestMetadata = (): FileMetadata => ({
  id: 1,
  version: "1.0.0",
  createdAt: Date.now(),
});

export const createTestKiyoDataFile = (
  overrides: Partial<KiyoVaultData> = {},
): KiyoVaultData => ({
  version: 1,
  fileName: "test.json",
  updatedAt: Date.now(),
  accounts: createTestAccounts(),
  templates: createTestTemplates(),
  metadata: [getDefaultMetadata()[0]],
  ...overrides,
});

export const createTestEncryptedFile = (
  overrides: Partial<EncryptedKiyoVaultData> = {},
): EncryptedKiyoVaultData => ({
  version: 1,
  encrypted: true,
  salt: "bW9ja1NhbHQxMjM0NTY3OA==",
  iv: "bW9ja1ZlY3RvcjEyMzQ=",
  ciphertext: "bW9ja0NpcGhlcnRleHQxMjM0NTY3ODkwYWJjZGVm",
  ...overrides,
});

export const createTestFileData = (
  overrides: Partial<FileRecord> = {},
): FileRecord => ({
  id: "active",
  fileName: "test.json",
  fileData: JSON.stringify(createTestKiyoDataFile()),
  encrypted: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  ...overrides,
});

export const createTestEncryptedFileData = (
  overrides: Partial<FileRecord> = {},
): FileRecord => ({
  id: "active",
  fileName: "test-encrypted.json",
  fileData: JSON.stringify(createTestEncryptedFile()),
  encrypted: true,
  salt: "bW9ja1NhbHQxMjM0NTY3OA==",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  ...overrides,
});