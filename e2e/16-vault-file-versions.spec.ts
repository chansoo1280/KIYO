import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { TEST_PIN } from './fixtures/test-data';
import { createVault } from './utils/vault-creation';
import { ACCOUNT_LIST_URL } from './utils/account-helpers';
import { AccountListPage } from './pages/HomePage';

/**
 * 파일 형식 버전별 복원(마이그레이션) 확인.
 *
 * e2e/fixtures/vault-files/의 샘플은 옛 형식 그대로 커밋해 둔 파일이다(generate.mjs로 만든다).
 * 샘플을 다시 만들지 않고 계속 열어 봐서, 새 코드가 옛 파일을 못 여는 회귀를 잡는다.
 *
 * | 샘플                              | 형식                                   | 여는 데 필요한 것       |
 * | --------------------------------- | -------------------------------------- | ----------------------- |
 * | v1-plain.json                     | 평문 볼트 v1 (옛 내용 모양)            | 없음                    |
 * | v1-encrypted.json                 | 암호화 볼트 v1 (PBKDF2 10만 회)        | PIN                     |
 * | v2-auto-backup-no-set-at.json     | 자동백업 v2, passwordSetAt 없음(옛 앱) | PIN + 자동백업 비밀번호 |
 * | v2-auto-backup.prev2.json         | 자동백업 v2 세대 파일, passwordSetAt   | PIN + 자동백업 비밀번호 |
 *
 * 샘플 안의 계정은 2026-08 이전 모양이다: packageNames 없이 packageName 하나, 템플릿에 '제목' 필드.
 */

const SAMPLE_DIR = fileURLToPath(new URL('./fixtures/vault-files/', import.meta.url));
const BACKUP_PASSWORD = 'e2e-backup-pw';

const sample = (name: string) => readFileSync(SAMPLE_DIR + name);

async function openRestoreDialog(page: Page) {
  await new AccountListPage(page).clickSettings();
  await page.getByRole('button', { name: '불러오기' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: '파일 열기' });
  await expect(dialog).toBeVisible({ timeout: 5000 });
  return dialog;
}

async function pickFile(dialog: ReturnType<Page['getByRole']>, name: string, buffer: Buffer) {
  await dialog.locator('input[type="file"]').setInputFiles({ name, mimeType: 'application/json', buffer });
}

type StoredFile = { fileName: string; data: { version?: number; encrypted?: boolean; protection?: string } };

async function storedFiles(page: Page): Promise<StoredFile[]> {
  return page.evaluate(async () => {
    const req = indexedDB.open('kiyo-db');
    return new Promise<StoredFile[]>((resolve, reject) => {
      req.onsuccess = () => {
        const all = req.result.transaction('files', 'readonly').objectStore('files').getAll();
        all.onsuccess = () =>
          resolve(
            (all.result as Array<{ fileName: string; fileData: string }>)
              .map(({ fileName, fileData }) => ({ fileName, data: JSON.parse(fileData) }))
              .sort((a, b) => a.fileName.localeCompare(b.fileName)),
          );
        all.onerror = () => reject(all.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
}

/** 복원된 계정의 내용이 그대로인지 본다: 목록 → 상세(아이디, 비밀번호). */
async function expectLegacyAccount(page: Page, title: string) {
  const list = new AccountListPage(page);
  await list.expectAccountCount(1);
  await list.clickAccount(title);
  await expect(page.getByText('legacy-user@example.com')).toBeVisible();
  await page.getByRole('button', { name: '비밀번호 보이기' }).first().click();
  await expect(page.getByText('Legacy!234')).toBeVisible();
}

test.describe('복원: 파일 형식 버전별 샘플', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await createVault(page, { fileName: 'restore-host' });
  });

  test('평문 볼트 v1: PIN 없이 열리고 옛 모양 계정이 그대로 보인다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v1-plain.json', sample('v1-plain.json'));

    await expect(dialog).toContainText('사용 안 함');
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 20000 });

    await expectLegacyAccount(page, 'V1 Plain Account');
    const stored = (await storedFiles(page)).find((f) => f.fileName === 'v1-plain.json');
    expect(stored?.data).toMatchObject({ version: 1 });
    expect(stored?.data.encrypted).not.toBe(true);
  });

  test('암호화 볼트 v1: PIN으로 열리고 기기에도 암호화 볼트로 저장된다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v1-encrypted.json', sample('v1-encrypted.json'));

    await expect(dialog.getByTestId('restore-backup-password')).toHaveCount(0);
    await dialog.getByPlaceholder('4~20자 PIN').fill(TEST_PIN);
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 20000 });

    await expectLegacyAccount(page, 'V1 Encrypted Account');
    const stored = (await storedFiles(page)).find((f) => f.fileName === 'v1-encrypted.json');
    expect(stored?.data).toMatchObject({ version: 1, encrypted: true });
  });

  test('자동백업 v2 (passwordSetAt 없는 옛 파일): 날짜 안내 없이 PIN + 비밀번호로 열리고, 기기에는 PIN 볼트로 저장된다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v2-auto-backup-no-set-at.json', sample('v2-auto-backup-no-set-at.json'));

    await expect(dialog).toContainText('자동백업 (PIN + 자동백업 비밀번호)');
    await expect(dialog.getByTestId('restore-backup-password-hint')).toHaveCount(0);
    await dialog.getByPlaceholder('4~20자 PIN').fill(TEST_PIN);
    await dialog.getByTestId('restore-backup-password').fill(BACKUP_PASSWORD);
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 30000 });

    await expectLegacyAccount(page, 'V2 Backup Account');
    const stored = (await storedFiles(page)).find((f) => f.fileName === 'v2-auto-backup-no-set-at.json');
    expect(stored?.data).toMatchObject({ version: 1, encrypted: true });
    expect(stored?.data.protection).toBeUndefined();
  });

  test('자동백업 v2 세대 파일 (passwordSetAt 있음): 날짜를 안내하고, 세대 표시 없는 이름으로 복원된다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v2-auto-backup.prev2.json', sample('v2-auto-backup.prev2.json'));

    await expect(dialog.getByTestId('restore-backup-password-hint')).toContainText('2026-12-01');
    await dialog.getByPlaceholder('4~20자 PIN').fill(TEST_PIN);
    await dialog.getByTestId('restore-backup-password').fill(BACKUP_PASSWORD);
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 30000 });

    await expectLegacyAccount(page, 'V2 Generation Account');
    expect((await storedFiles(page)).map((f) => f.fileName)).toEqual(['restore-host.json', 'v2-auto-backup.json']);
  });

  test('모르는 버전(평문 v2, v3)은 고르는 순간 막는다', async ({ page }) => {
    const plain = JSON.parse(sample('v1-plain.json').toString('utf8'));
    const backup = JSON.parse(sample('v2-auto-backup.prev2.json').toString('utf8'));
    const cases: Array<[string, unknown]> = [
      ['plain-v2.json', { ...plain, version: 2 }],
      ['backup-v3.json', { ...backup, version: 3 }],
    ];
    for (const [name, content] of cases) {
      const dialog = await openRestoreDialog(page);
      await pickFile(dialog, name, Buffer.from(JSON.stringify(content)));
      await expect(dialog.getByTestId('restore-file-error'), name).toContainText('지원하지 않는 형식');
      await expect(dialog.getByRole('button', { name: '열기' }), name).toBeDisabled();
      await dialog.getByRole('button', { name: '취소' }).click();
      await expect(dialog).toBeHidden();
    }
  });
});
