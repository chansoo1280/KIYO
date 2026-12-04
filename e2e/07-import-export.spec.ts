import { test, expect, type Page, type Download } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { TEST_PIN, WRONG_PIN } from './fixtures/test-data';
import { HomePage, AccountListPage } from './pages/HomePage';
import { createAccount, ACCOUNT_LIST_URL, type NewAccount } from './utils/account-helpers';
import { createVault } from './utils/vault-creation';

const ACCOUNTS: NewAccount[] = [
  { title: 'GitHub', url: 'https://github.com', username: 'devuser', password: 'GitHub123!', note: 'Personal GitHub' },
  { title: 'Gmail', url: 'https://gmail.com', username: 'myemail@gmail.com', password: 'Gmail456!', note: 'Personal email' },
];

/** 설정 → 백업 "저장" → 다이얼로그에서 저장하고, 내려받은 파일 내용을 돌려준다. */
async function exportBackup(
  page: Page,
  accountListPage: AccountListPage,
  options: { encrypted: boolean; pin?: string },
): Promise<{ download: Download; text: string }> {
  await accountListPage.clickSettings();
  await page.getByRole('button', { name: '저장' }).first().click();

  const dialog = page.getByRole('dialog').filter({ hasText: '백업 파일 저장' });
  await expect(dialog).toBeVisible({ timeout: 5000 });

  const checkbox = dialog.locator('input[type="checkbox"]');
  if (options.encrypted) {
    await checkbox.check();
    await dialog.getByPlaceholder('4~20자 PIN').fill(options.pin ?? TEST_PIN);
  } else {
    await checkbox.uncheck();
  }

  // 다운로드 대기는 클릭 전에 setup (동기 fire되는 download 이벤트를 놓치지 않도록)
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
    // 비밀번호 값까지 들어 있어야 복원 가능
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

  test('암호화 백업 → 다른 볼트에서 복원 → 계정이 그대로 돌아온다 (틀린 PIN은 거부)', async ({ page }) => {
    const { download } = await exportBackup(page, accountListPage, { encrypted: true });
    const backupBuffer = await readFile(await download.path());

    // 다른(빈) 볼트로 전환
    await page.getByRole('button', { name: '이동' }).click();
    await expect(page.getByText('파일을 선택하세요', { exact: true })).toBeVisible({ timeout: 5000 });
    await createVault(page, { fileName: 'test-restore-target' });
    await accountListPage.expectAccountCount(0);

    // 설정 → 복원
    await accountListPage.clickSettings();
    await page.getByRole('button', { name: '불러오기' }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: '파일 열기' });
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await dialog.locator('input[type="file"]').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/json',
      buffer: backupBuffer,
    });
    await expect(dialog).toContainText('test-backup-source-backup.json');
    await expect(dialog).toContainText('암호화: 사용');

    // 틀린 PIN → 에러, 다이얼로그 유지
    await dialog.getByPlaceholder('4~20자 PIN').fill(WRONG_PIN);
    await dialog.getByRole('button', { name: '열기' }).click();
    await expect(dialog.locator('[role="alert"]')).toBeVisible({ timeout: 10000 });
    await expect(dialog).toBeVisible();

    // 올바른 PIN → 복원된 볼트가 열린다
    await dialog.getByPlaceholder('4~20자 PIN').fill(TEST_PIN);
    await dialog.getByRole('button', { name: '열기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });

    await accountListPage.expectAccountCount(ACCOUNTS.length);
    await accountListPage.clickAccount('GitHub');
    await expect(page.getByText('devuser')).toBeVisible();
    await page.getByRole('button', { name: '비밀번호 보이기' }).click();
    await expect(page.getByText('GitHub123!')).toBeVisible();
  });
});
