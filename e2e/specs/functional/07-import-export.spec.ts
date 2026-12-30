import { expect, type Page, type Download } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { readFile } from 'node:fs/promises';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage, AccountListPage } from '../../pages/HomePage';
import { createAccount, ACCOUNT_LIST_URL, type NewAccount } from '../../utils/account-helpers';
import { createVault } from '../../utils/vault-creation';
import { moveToOtherFile, openRestoreDialog } from '../../utils/settings-helpers';

const EXPORT_PASSWORD = 'export-pass-12';

const ACCOUNTS: NewAccount[] = [
  { title: 'GitHub', url: 'https://github.com', username: 'devuser', password: 'GitHub123!', note: 'Personal GitHub' },
  { title: 'Gmail', url: 'https://gmail.com', username: 'myemail@gmail.com', password: 'Gmail456!', note: 'Personal email' },
];

async function exportBackup(
  page: Page,
  accountListPage: AccountListPage,
  options: { encrypted: boolean; password?: string },
): Promise<{ download: Download; text: string }> {
  await accountListPage.openSettingsSection('백업');
  await page.getByRole('button', { name: '저장' }).first().click();

  const dialog = page.getByRole('dialog').filter({ hasText: '백업 파일 저장' });
  await expect(dialog).toBeVisible({ timeout: 5000 });

  const checkbox = dialog.locator('input[type="checkbox"]');
  if (options.encrypted) {
    await checkbox.check();
    await dialog.getByTestId('export-password').fill(options.password ?? EXPORT_PASSWORD);
    await dialog.getByTestId('export-password-confirm').fill(options.password ?? EXPORT_PASSWORD);
  } else {
    await checkbox.uncheck();
  }

  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '저장' }).click();
  const download = await downloadPromise;
  await expect(page.getByText('백업 파일을 저장했습니다.')).toBeVisible({ timeout: 5000 });

  const path = await download.path();
  const text = await readFile(path, 'utf8');
  return { download, text };
}

test.describe('백업 내보내기 / 가져오기 (Import/Export)', () => {
  let homePage: HomePage;
  let accountListPage: AccountListPage;

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());

    homePage = new HomePage(page);
    accountListPage = new AccountListPage(page);

    await homePage.createFile('test-backup-source', true, TEST_PIN);
    for (const account of ACCOUNTS) {
      await createAccount(page, account);
    }
    await accountListPage.expectAccountCount(ACCOUNTS.length);
  });

  test('비암호화 백업: 내려받은 파일에 계정 데이터가 그대로 들어 있다', async ({ page }) => {
    const { download, text } = await exportBackup(page, accountListPage, { encrypted: false });

    expect(download.suggestedFilename()).toBe('test-backup-source-backup.json');
    const json = JSON.parse(text);
    expect(json.encrypted).not.toBe(true);
    const titles = (json.accounts as Array<{ title: string }>).map((a) => a.title).sort();
    expect(titles).toEqual(ACCOUNTS.map((a) => a.title).sort());
    expect(text).toContain('GitHub123!');
  });

  test('암호화 백업: 파일에 평문 비밀번호/제목이 없다', async ({ page }) => {
    const { text } = await exportBackup(page, accountListPage, { encrypted: true });

    const json = JSON.parse(text);
    expect(json.encrypted).toBe(true);
    expect(typeof json.ciphertext).toBe('string');
    expect(json.ciphertext.length).toBeGreaterThan(0);
    for (const account of ACCOUNTS) {
      expect(text).not.toContain(account.password);
      expect(text).not.toContain(account.username);
    }
  });

  test('암호화 백업 → 다른 볼트에서 복원 → 계정이 그대로 돌아온다 (틀린 비밀번호는 거부)', async ({ page }) => {
    const { download } = await exportBackup(page, accountListPage, { encrypted: true });
    const backupBuffer = await readFile(await download.path());

    await moveToOtherFile(page);
    await expect(page.getByText('내 볼트', { exact: true })).toBeVisible({ timeout: 5000 });
    await createVault(page, { fileName: 'test-restore-target' });
    await accountListPage.expectAccountCount(0);

    await accountListPage.openSettingsSection('백업');
    await expect(page.getByRole('button', { name: '불러오기' })).toHaveCount(0);
    await expect(page.getByTestId('restore-guide')).toContainText("'파일 선택'");
    await moveToOtherFile(page);
    const dialog = await openRestoreDialog(page);
    await dialog.locator('input[type="file"]').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/json',
      buffer: backupBuffer,
    });
    await expect(dialog).toContainText('test-backup-source-backup.json');
    await expect(dialog).toContainText('암호화: 내보내기 비밀번호');
    await expect(dialog.getByTestId('restore-export-pin-hint')).toContainText('PIN 변경');

    await dialog.getByTestId('restore-export-password').fill('wrong-password-1');
    await dialog.getByRole('button', { name: '열기' }).click();
    await expect(dialog.locator('[role="alert"]')).toContainText('비밀번호가 맞지 않거나 파일이 손상되었습니다', { timeout: 15000 });
    await expect(dialog).toBeVisible();

    await dialog.getByTestId('restore-export-password').fill(EXPORT_PASSWORD);
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });

    await accountListPage.expectAccountCount(ACCOUNTS.length);
    await accountListPage.clickAccount('GitHub');
    await expect(page.getByText('devuser')).toBeVisible();
    await page.getByRole('button', { name: '비밀번호 보이기' }).click();
    await expect(page.getByText('GitHub123!')).toBeVisible();
  });
});
