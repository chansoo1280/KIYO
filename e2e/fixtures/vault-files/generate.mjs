import { webcrypto } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const force = process.argv.includes('--force');
const PIN = '1234';
const BACKUP_PASSWORD = 'e2e-backup-pw';
const EXPORT_PASSWORD = 'e2e-export-pw1';
const T = Date.UTC(2026, 7, 1);

const b64 = (bytes) => Buffer.from(bytes).toString('base64');

function legacyVault(fileName, title) {
  return {
    version: 1,
    fileName,
    updatedAt: T,
    accounts: [
      {
        id: 1,
        templateId: 'legacy-template',
        title,
        tags: ['old'],
        favorite: true,
        fields: [
          { id: 'f1', label: '제목', type: 'text', value: title, order: 0 },
          { id: 'f2', label: '아이디/이메일', type: 'email', value: 'legacy-user@example.com', order: 1 },
          { id: 'f3', label: '비밀번호', type: 'password', value: 'Legacy!234', order: 2 },
        ],
        createdAt: T,
        updatedAt: T,
        packageName: 'com.example.legacy',
      },
    ],
    templates: [
      {
        id: 'legacy-template',
        name: 'Legacy Template',
        icon: '🔑',
        sortOrder: 0,
        fields: [
          { label: '제목', type: 'text', defaultValue: '' },
          { label: '아이디/이메일', type: 'email', defaultValue: '' },
          { label: '비밀번호', type: 'password', defaultValue: '' },
        ],
        createdAt: T,
        updatedAt: T,
      },
    ],
    metadata: [{ id: 1, version: '0.1.0', createdAt: T }],
  };
}

const enc = new TextEncoder();
const rand = (n) => webcrypto.getRandomValues(new Uint8Array(n));

async function aesKey(secret, salt, iterations) {
  const material = await webcrypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return webcrypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
}

async function seal(data, secret, iterations) {
  const salt = rand(16);
  const iv = rand(12);
  const key = await aesKey(secret, salt, iterations);
  const ciphertext = new Uint8Array(
    await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data))),
  );
  return { salt: b64(salt), iv: b64(iv), ciphertext: b64(ciphertext) };
}

async function encryptedVaultV1(data) {
  return { version: 1, encrypted: true, ...(await seal(data, PIN, 100_000)) };
}

async function autoBackupV2(data, passwordSetAt) {
  const iterations = 600_000;
  return {
    version: 2,
    encrypted: true,
    protection: 'pin+backup-password',
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations },
    ...(await seal(data, `${PIN}\u0000${BACKUP_PASSWORD}`, iterations)),
    ...(passwordSetAt ? { passwordSetAt } : {}),
  };
}

async function exportV3(data) {
  const iterations = 600_000;
  return {
    version: 3,
    encrypted: true,
    protection: 'export-password',
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations },
    ...(await seal(data, EXPORT_PASSWORD, iterations)),
  };
}

const samples = {
  'v1-plain.json': async () => legacyVault('v1-plain.json', 'V1 Plain Account'),
  'v1-encrypted.json': async () => encryptedVaultV1(legacyVault('v1-encrypted.json', 'V1 Encrypted Account')),
  'v2-auto-backup-no-set-at.json': async () =>
    autoBackupV2(legacyVault('v2-auto-backup-no-set-at.json', 'V2 Backup Account')),
  'v2-auto-backup.prev2.json': async () =>
    autoBackupV2(legacyVault('v2-auto-backup.json', 'V2 Generation Account'), Date.UTC(2026, 11, 1, 3)),
  'v3-export.json': async () => exportV3(legacyVault('v3-export.json', 'V3 Export Account')),
  'v1-plain-autofill-disabled.json': async () => {
    const base = legacyVault('v1-plain-autofill-disabled.json', 'V1 Autofill Disabled Account');
    return {
      ...base,
      accounts: [{ ...base.accounts[0], autofillEnabled: false }],
      templates: [{ ...base.templates[0], autofillEnabled: false }],
    };
  },
  'v1-plain-account-icons.json': async () => {
    const base = legacyVault('v1-plain-account-icons.json', 'Icon Bank Account');
    return {
      ...base,
      accounts: [
        { ...base.accounts[0], id: 1, title: 'Icon Bank Account', iconId: 'generic:bank' },
        { ...base.accounts[0], id: 2, title: 'Unknown Future Icon', iconId: 'generic:unknown-future' },
        { ...base.accounts[0], id: 3, title: 'GitHub Account', domain: 'github.com', websiteUrl: 'https://github.com' },
      ],
    };
  },
};

for (const [name, make] of Object.entries(samples)) {
  const path = join(dir, name);
  if (existsSync(path) && !force) continue;
  writeFileSync(path, JSON.stringify(await make(), null, 2) + '\n');
  console.log('wrote', name);
}
