import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage, AccountListPage } from '../../pages/HomePage';
import { leaveSettingsDetail } from '../../utils/settings-helpers';
import { createAccount } from '../../utils/account-helpers';

test.describe('데이터 지속성 (Persistence after Reload)', () => {
  let homePage: HomePage;
  let accountListPage: AccountListPage;

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());

    homePage = new HomePage(page);
    accountListPage = new AccountListPage(page);
  });

  test('설정(자동잠금, 테마, 글자크기) 유지 확인', async ({ page }) => {
    await homePage.createFile('test-persistence-settings', true, TEST_PIN);
    await page.waitForLoadState('networkidle');

    await accountListPage.openSettingsSection('잠금·인증');

    const autoLockSelect = page.locator('select[aria-label="자동잠금 시간 선택"]');
    await expect(autoLockSelect).toBeVisible({ timeout: 5000 });
    await autoLockSelect.selectOption('10m');
    await expect(page.locator('text=자동잠금: 10분로 설정되었습니다.')).toBeVisible({ timeout: 5000 });

    await accountListPage.openSettingsSection('화면 표시');

    const themeToggle = page.getByRole('switch', { name: /다크모드/ });
    await expect(themeToggle).toBeVisible({ timeout: 5000 });
    const initialTheme = await themeToggle.getAttribute('aria-checked');
    await themeToggle.click();
    await expect(themeToggle).not.toHaveAttribute('aria-checked', initialTheme ?? '');

    const fontSizeSelect = page.locator('select[aria-label="글자 크기 선택"]');
    await expect(fontSizeSelect).toBeVisible({ timeout: 5000 });
    await fontSizeSelect.selectOption('large');
    await expect(page.locator('text=글자크기: 크게로 변경되었습니다.')).toBeVisible({ timeout: 5000 });

    await leaveSettingsDetail(page);
    const listTab = page.locator('button[aria-label="List"], button:has-text("📋")').first();
    await listTab.click();
    await page.waitForURL('**/accounts', { timeout: 5000 });
    await page.waitForLoadState('networkidle');

    await page.reload();
    await page.waitForLoadState('networkidle');

    await page.waitForURL('**/auth', { timeout: 10000 });
    await page.fill('input[type="password"]', TEST_PIN);
    await page.getByRole('button', { name: '확인' }).click();
    await page.waitForURL('**/accounts', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    await accountListPage.openSettingsSection('잠금·인증');
    await expect(autoLockSelect).toHaveValue('10m');

    await accountListPage.openSettingsSection('화면 표시');
    const newTheme = await themeToggle.getAttribute('aria-checked');
    expect(newTheme).not.toBe(initialTheme);

    await expect(fontSizeSelect).toHaveValue('large');
  });

  test('비암호화 볼트는 새로고침 후 PIN 없이 바로 접근 가능', async ({ page }) => {
    await homePage.createFile('test-unencrypted-persistence', false, TEST_PIN);
    await page.waitForLoadState('networkidle');

    await createAccount(page, {
      title: 'Unencrypted Account',
      url: 'https://unencrypted.com',
      username: 'testuser',
      password: 'TestPass123!',
      note: 'Unencrypted test',
    });

    await accountListPage.expectAccountCount(1);

    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveURL(/\/accounts/);
    await accountListPage.addAccountButton.waitFor({ state: 'visible', timeout: 10000 });
    await accountListPage.expectAccountCount(1);

    await accountListPage.clickAccount('Unencrypted Account');
    await page.waitForURL('**/accounts/**', { timeout: 5000 });
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Unencrypted Account')).toBeVisible();
    await expect(page.locator('text=testuser')).toBeVisible();
    await expect(page.locator('text=Unencrypted test')).toBeVisible();
  });

  test('암호화 볼트 데이터는 IndexedDB에 정확히 저장됨 (새로고침 후 복구 가능)', async ({ page }) => {
    await homePage.createFile('test-indexeddb-persistence', true, TEST_PIN);
    await page.waitForLoadState('networkidle');

    const accounts = [
      { title: 'GitHub Personal', url: 'https://github.com', username: 'devuser', password: 'GitHub123!', note: 'Personal GitHub' },
      { title: 'Gmail Work', url: 'https://gmail.com', username: 'work@company.com', password: 'Gmail456!', note: 'Work email' },
      { title: 'AWS Console', url: 'https://aws.amazon.com/console', username: 'awsadmin', password: 'AWS789!', note: 'AWS admin' },
    ];

    for (const account of accounts) {
      await createAccount(page, account);
    }

    await accountListPage.expectAccountCount(3);

    await page.reload();
    await page.waitForLoadState('networkidle');

    await page.waitForURL('**/auth', { timeout: 10000 });
    await expect(page.locator('input[type="password"]')).toBeVisible({ timeout: 5000 });

    await page.fill('input[type="password"]', TEST_PIN);
    await page.getByRole('button', { name: '확인' }).click();
    await page.waitForURL('**/accounts', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    await accountListPage.addAccountButton.waitFor({ state: 'visible', timeout: 10000 });

    const indexedDBInfo = await page.evaluate(async () => {
      return new Promise<{
        files?: Array<{ id: string; fileName: string; fileData: string; encrypted: boolean }>;
        dbVersion?: number;
        error?: string;
        stores?: string[];
      }>((resolve) => {
        const dbName = 'kiyo-db';

        const request = indexedDB.open(dbName);
        request.onsuccess = (event: Event) => {
          const target = event.target as IDBOpenDBRequest | null;
          if (!target) {
            resolve({ error: 'no target' });
            return;
          }
          const db = target.result;
          if (!db.objectStoreNames.contains('files')) {
            resolve({ error: 'files store not found', stores: Array.from(db.objectStoreNames) });
            db.close();
            return;
          }
          const transaction = db.transaction(['files'], 'readonly');

          const filesStore = transaction.objectStore('files');

          const filesRequest = filesStore.getAll();

          new Promise<unknown>((resolve) => {
            filesRequest.onsuccess = () => resolve(filesRequest.result);
          })
            .then((files) => {
              resolve({ files: files as Array<{ id: string; fileName: string; fileData: string; encrypted: boolean }>, dbVersion: db.version });
              db.close();
            });
        };
        request.onerror = () => resolve({ error: request.error?.message ?? 'unknown' });
      });
    });

    expect(indexedDBInfo.files).toBeDefined();
    expect(Array.isArray(indexedDBInfo.files)).toBe(true);
    const files = indexedDBInfo.files!;
    expect(files.length).toBeGreaterThan(0);

    const activeFile = files.find(
      (f) => f.id === "test-indexeddb-persistence.json",
    );
    expect(activeFile).toBeDefined();
    const file = activeFile!;
    expect(file.fileName).toBe('test-indexeddb-persistence.json');
    expect(file.encrypted).toBe(true);

    expect(typeof file.fileData).toBe('string');
    const parsedSnapshot = JSON.parse(file.fileData);
    expect(parsedSnapshot.encrypted).toBe(true);
    expect(typeof parsedSnapshot.ciphertext).toBe('string');
    expect(parsedSnapshot.ciphertext.length).toBeGreaterThan(0);
  });
});