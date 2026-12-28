import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { createVault } from '../../utils/vault-creation';
import { ACCOUNT_LIST_URL } from '../../utils/account-helpers';
import { AccountListPage } from '../../pages/HomePage';

const SAMPLE_DIR = fileURLToPath(new URL('../../fixtures/vault-files/', import.meta.url));
const BACKUP_PASSWORD = 'e2e-backup-pw';
const EXPORT_PASSWORD = 'e2e-export-pw1';

const sample = (name: string) => readFileSync(SAMPLE_DIR + name);

async function openRestoreDialog(page: Page) {
  await new AccountListPage(page).openSettingsSection('백업/복원');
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

  test('내보내기 v3: 비밀번호 하나로 열리고, 그 비밀번호가 볼트 PIN이 된다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v3-export.json', sample('v3-export.json'));

    await expect(dialog).toContainText('암호화: 내보내기 비밀번호');
    await expect(dialog.getByPlaceholder('4~20자 PIN')).toHaveCount(0);
    await expect(dialog.getByTestId('restore-backup-password')).toHaveCount(0);
    await dialog.getByTestId('restore-export-password').fill(EXPORT_PASSWORD);
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 30000 });

    await expectLegacyAccount(page, 'V3 Export Account');
    const stored = (await storedFiles(page)).find((f) => f.fileName === 'v3-export.json');
    expect(stored?.data).toMatchObject({ version: 1, encrypted: true });
    expect(stored?.data.protection).toBeUndefined();
  });

  test('모르는 버전(평문 v2, 자동백업 v3, 반복 횟수 범위 밖 v3)은 고르는 순간 막는다', async ({ page }) => {
    const plain = JSON.parse(sample('v1-plain.json').toString('utf8'));
    const backup = JSON.parse(sample('v2-auto-backup.prev2.json').toString('utf8'));
    const exported = JSON.parse(sample('v3-export.json').toString('utf8'));
    const cases: Array<[string, unknown]> = [
      ['plain-v2.json', { ...plain, version: 2 }],
      ['backup-v3.json', { ...backup, version: 3 }],
      ['export-iter.json', { ...exported, kdf: { ...exported.kdf, iterations: 1_000_000_000 } }],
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

  test('평문 볼트 v1 (autofillEnabled=false): 계정 목록에 보이고 편집 화면 스위치는 꺼짐', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v1-plain-autofill-disabled.json', sample('v1-plain-autofill-disabled.json'));
    await expect(dialog).toContainText('사용 안 함');
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 20000 });

    const list = new AccountListPage(page);
    await list.expectAccountCount(1);
    await list.clickAccount('V1 Autofill Disabled Account');
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 5000 });

    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });

    await page.getByRole('button', { name: /자동완성 설정/ }).click();

    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toBeHidden();

    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 5000 });
    await page.getByRole('dialog', { name: 'V1 Autofill Disabled Account' }).getByRole('button', { name: '닫기', exact: true }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });
  });

  test('기존 샘플(autofillEnabled 값 없음)으로 연 계정의 편집 스위치는 켜짐', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v1-plain.json', sample('v1-plain.json'));
    await expect(dialog).toContainText('사용 안 함');
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 20000 });

    const list = new AccountListPage(page);
    await list.expectAccountCount(1);
    await list.clickAccount('V1 Plain Account');
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 5000 });

    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });

    await page.getByRole('button', { name: /자동완성 설정/ }).click();

    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toBeVisible();
  });

  test('아이콘 값이 있는 평문 볼트 v1: 은행 아이콘·첫 글자·GitHub 아이콘이 각 카드에 보인다', async ({ page }) => {
    const dialog = await openRestoreDialog(page);
    await pickFile(dialog, 'v1-plain-account-icons.json', sample('v1-plain-account-icons.json'));
    await expect(dialog).toContainText('사용 안 함');
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 20000 });

    const list = new AccountListPage(page);
    await list.expectAccountCount(3);

    const account1 = list.accountItems.filter({ hasText: 'Icon Bank Account' }).first();
    await expect(account1.getByRole('img', { name: '은행 아이콘' })).toBeVisible();
    await expect(account1.getByTestId('account-title')).toHaveText('Icon Bank Account');

    const account2 = list.accountItems.filter({ hasText: 'Unknown Future Icon' }).first();
    await expect(account2.getByTestId('account-title')).toHaveText('Unknown Future Icon');
    await expect(account2.getByTestId('account-initial')).toContainText('U');
    await expect(account2.getByRole('img', { name: '알 수 없는 아이콘' })).not.toBeVisible();

    const account3 = list.accountItems.filter({ hasText: 'GitHub Account' }).first();
    await expect(account3.getByRole('img', { name: 'GitHub 아이콘' })).toBeVisible();
    await expect(account3.getByTestId('account-title')).toHaveText('GitHub Account');
  });
});
