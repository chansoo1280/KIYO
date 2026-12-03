import { test, expect, type Page } from '@playwright/test';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { TEST_PIN } from './fixtures/test-data';
import { HomePage, AccountListPage } from './pages/HomePage';
import { ACCOUNT_LIST_URL } from './utils/account-helpers';

async function setAutoLock(page: Page, accountListPage: AccountListPage, value: 'none' | '1m') {
  await accountListPage.clickSettings();
  const autoLockSelect = page.locator('select[aria-label="자동잠금 시간 선택"]');
  await expect(autoLockSelect).toBeVisible({ timeout: 5000 });
  await autoLockSelect.selectOption(value);
  await expect(
    page.getByText(value === 'none' ? '자동잠금이 비활성화되었습니다.' : '자동잠금: 1분로 설정되었습니다.'),
  ).toBeVisible({ timeout: 5000 });

  await page.locator('button[aria-label="List"]').first().click();
  await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });
}

test.describe('잠금 (Lock)', () => {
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

  test.describe('새로고침 잠금 (Reload)', () => {
    test('새로고침하면 키가 사라져 /auth로 이동 → PIN 입력 후 다시 진입 가능', async ({ page }) => {
      await homePage.createFile('test-manual-lock', true, TEST_PIN);

      // cryptoKey는 메모리에만 있으므로 새로고침 시 상실 → 잠금
      await page.reload();
      await page.waitForURL('**/auth', { timeout: 10000 });
      await expect(page.locator('input[type="password"]')).toBeVisible({ timeout: 5000 });
      await expect(page.getByText('PIN 번호', { exact: true })).toBeVisible();

      await page.fill('input[type="password"]', TEST_PIN);
      await page.getByRole('button', { name: '확인' }).click();

      await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });
      await expect(accountListPage.addAccountButton).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('자동 잠금 (Auto Lock)', () => {
    // 브라우저 시계를 가짜로 돌려 실제 타이머(useAutoLock)를 검증한다.
    test.beforeEach(async ({ page }) => {
      await page.clock.install();
      await page.goto('/');
      await page.waitForLoadState('networkidle');
    });

    test('1분 설정 시 활동이 없으면 1분 뒤 /auth로 잠긴다', async ({ page }) => {
      await homePage.createFile('test-auto-lock-1m', true, TEST_PIN);
      await setAutoLock(page, accountListPage, '1m');

      // 30초: 아직 잠기지 않음
      await page.clock.runFor(30_000);
      await expect(page).toHaveURL(ACCOUNT_LIST_URL);

      // 마지막 활동 후 1분이 지나면 잠김
      await page.clock.runFor(35_000);
      await page.waitForURL('**/auth', { timeout: 5000 });

      // 다시 PIN으로 열 수 있다
      await page.fill('input[type="password"]', TEST_PIN);
      await page.getByRole('button', { name: '확인' }).click();
      await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });
    });

    test('1분 설정이어도 사용자 활동이 있으면 타이머가 다시 시작된다', async ({ page }) => {
      await homePage.createFile('test-auto-lock-activity', true, TEST_PIN);
      await setAutoLock(page, accountListPage, '1m');

      await page.clock.runFor(45_000);
      // 활동(클릭) → 마지막 활동 시각 갱신
      await page.getByRole('heading').first().click();
      await page.clock.runFor(45_000);
      // 첫 시점부터 90초가 지났지만 마지막 활동 후 45초라 잠기지 않아야 한다
      await expect(page).toHaveURL(ACCOUNT_LIST_URL);

      await page.clock.runFor(20_000);
      await page.waitForURL('**/auth', { timeout: 5000 });
    });

    test('"미사용" 설정 시 오래 지나도 잠기지 않는다', async ({ page }) => {
      await homePage.createFile('test-auto-lock-none', true, TEST_PIN);
      await setAutoLock(page, accountListPage, 'none');

      // 가장 긴 옵션(30분)보다 길게 흘려도 잠기지 않아야 한다
      await page.clock.runFor(31 * 60_000);
      await expect(page).toHaveURL(ACCOUNT_LIST_URL);
      await expect(accountListPage.addAccountButton).toBeVisible();
    });
  });
});
