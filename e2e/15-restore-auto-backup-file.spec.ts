import { test, expect, type Page } from '@playwright/test';
import { webcrypto } from 'node:crypto';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { TEST_PIN } from './fixtures/test-data';
import { createVault } from './utils/vault-creation';
import { ACCOUNT_LIST_URL } from './utils/account-helpers';
import { AccountListPage } from './pages/HomePage';

/**
 * 복원 다이얼로그의 파일 형식 판정 (docs/specs/auto-backup.md 미결 이슈 6, 7, 10).
 *
 * 자동백업 파일은 Android에서만 만들어지므로, 앱과 같은 형식(PBKDF2-SHA256 + AES-GCM,
 * PIN + "\u0000" + 자동백업 비밀번호)으로 테스트 안에서 만든다.
 */

const BACKUP_PASSWORD = 'e2e-backup-pw';
const ITERATIONS = 600_000;
const PASSWORD_SET_AT = new Date(2026, 11, 1, 12).getTime();

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

async function makeAutoBackupFile(vaultFileName: string, pin: string, password: string) {
  const vault = {
    version: 1,
    fileName: vaultFileName,
    updatedAt: Date.now(),
    accounts: [
      {
        id: 1,
        title: 'Restored Account',
        templateId: '1',
        fields: [],
        tags: [],
        favorite: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ],
    templates: [],
    metadata: [{ id: 1, version: '0.1.0', createdAt: Date.now() }],
  };
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const material = await webcrypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${pin}\u0000${password}`),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const key = await webcrypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const ciphertext = new Uint8Array(
    await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(vault))),
  );
  return {
    version: 2,
    encrypted: true,
    protection: 'pin+backup-password',
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS },
    salt: b64(salt),
    iv: b64(iv),
    ciphertext: b64(ciphertext),
    passwordSetAt: PASSWORD_SET_AT,
  };
}

async function openRestoreDialog(page: Page) {
  await new AccountListPage(page).clickSettings();
  await page.getByRole('button', { name: '불러오기' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: '파일 열기' });
  await expect(dialog).toBeVisible({ timeout: 5000 });
  return dialog;
}

async function pickFile(dialog: ReturnType<Page['getByRole']>, name: string, content: unknown) {
  await dialog.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
  });
}

async function dbFileNames(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const req = indexedDB.open('kiyo-db');
    return new Promise<string[]>((resolve, reject) => {
      req.onsuccess = () => {
        const all = req.result.transaction('files', 'readonly').objectStore('files').getAll();
        all.onsuccess = () => resolve((all.result as Array<{ fileName: string }>).map((f) => f.fileName).sort());
        all.onerror = () => reject(all.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
}

test.describe('복원: 자동백업 파일 판정', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await createVault(page, { fileName: 'restore-host' });
  });

  test('자동백업 세대 파일: 비밀번호를 정한 날짜를 보여 주고, PIN + 비밀번호로 열면 세대 표시 없는 이름으로 복원된다', async ({ page }) => {
    const file = await makeAutoBackupFile('restored.json', TEST_PIN, BACKUP_PASSWORD);
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'restored.prev1.json', file);

    await expect(dialog).toContainText('자동백업 (PIN + 자동백업 비밀번호)');
    await expect(dialog.getByTestId('restore-backup-password-hint')).toContainText('2026-12-01');

    await dialog.getByPlaceholder('4~20자 PIN').fill(TEST_PIN);
    await dialog.getByTestId('restore-backup-password').fill(BACKUP_PASSWORD);
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 20000 });

    await expect(page.getByText('Restored Account')).toBeVisible({ timeout: 5000 });
    expect(await dbFileNames(page)).toEqual(['restore-host.json', 'restored.json']);
  });

  test('version 2지만 자동백업 형식이 아닌 파일은 고르는 순간 막는다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'odd.json', { version: 2, encrypted: true, salt: 'a', iv: 'b', ciphertext: 'c' });

    await expect(dialog.getByTestId('restore-file-error')).toContainText('지원하지 않는 형식');
    await expect(dialog.getByTestId('restore-backup-password')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: '열기' })).toBeDisabled();
  });

  test('JSON이 아닌 파일도 고르는 순간 막는다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'broken.json', 'not json at all');

    await expect(dialog.getByTestId('restore-file-error')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '열기' })).toBeDisabled();
  });
});
