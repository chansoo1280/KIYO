// 버전별 볼트 샘플 파일을 만든다. e2e/16-vault-file-versions.spec.ts가 이 파일들을 그대로 불러온다.
// 한 번 만들어 커밋해 두고, 새 파일 형식이 생기면 여기에 추가한 뒤 다시 실행한다.
//   node e2e/fixtures/vault-files/generate.mjs
// 기존 샘플은 다시 만들지 않는다(옛 앱이 만든 파일을 계속 열 수 있는지 보려는 것이므로). --force로만 덮어쓴다.
import { webcrypto } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const force = process.argv.includes('--force');
const PIN = '1234';
const BACKUP_PASSWORD = 'e2e-backup-pw';
const T = Date.UTC(2026, 7, 1); // 고정 시각: 샘플 내용이 실행할 때마다 바뀌지 않게

const b64 = (bytes) => Buffer.from(bytes).toString('base64');

// 2026-08 이전 내용 모양: packageNames 없음, 단일 packageName, 템플릿에 '제목' 필드가 있던 시절.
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

// 일반 암호화 볼트 v1: PIN, PBKDF2 10만 회 (src/crypto/encryption.ts)
async function encryptedVaultV1(data) {
  return { version: 1, encrypted: true, ...(await seal(data, PIN, 100_000)) };
}

// 자동백업 v2: PIN + "\0" + 자동백업 비밀번호, PBKDF2 60만 회 (src/crypto/backupEncryption.ts)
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

const samples = {
  'v1-plain.json': async () => legacyVault('v1-plain.json', 'V1 Plain Account'),
  'v1-encrypted.json': async () => encryptedVaultV1(legacyVault('v1-encrypted.json', 'V1 Encrypted Account')),
  // PR 74 이전 자동백업 파일: passwordSetAt 없음
  'v2-auto-backup-no-set-at.json': async () =>
    autoBackupV2(legacyVault('v2-auto-backup-no-set-at.json', 'V2 Backup Account')),
  // PR 74 이후 자동백업 세대 파일: passwordSetAt 있음
  'v2-auto-backup.prev2.json': async () =>
    autoBackupV2(legacyVault('v2-auto-backup.json', 'V2 Generation Account'), Date.UTC(2026, 11, 1, 3)),
};

for (const [name, make] of Object.entries(samples)) {
  const path = join(dir, name);
  if (existsSync(path) && !force) continue;
  writeFileSync(path, JSON.stringify(await make(), null, 2) + '\n');
  console.log('wrote', name);
}
