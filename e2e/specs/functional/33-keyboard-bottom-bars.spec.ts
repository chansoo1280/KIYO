import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { seedTestAccountsViaIndexedDB } from '../../utils/test-data-seed-indexeddb';

const FULL = { width: 390, height: 844 };
const WITH_KEYBOARD = { width: 390, height: 500 };

const bars = (page: Page) => [
  page.getByRole('navigation', { name: '하단 탐색' }),
  page.getByTestId('vault-status-strip'),
  page.getByRole('button', { name: 'Add account' }),
];

test.describe('키보드가 올라온 동안의 하단 막대', () => {
  test.use({ viewport: FULL });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await seedTestAccountsViaIndexedDB(page, { accountCount: 20 });
  });

  test('검색 중 키보드가 화면을 줄이면 하단 막대를 숨기고, 키보드가 내려가면 다시 보인다', async ({ page }) => {
    for (const bar of bars(page)) await expect(bar).toBeVisible();
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByPlaceholder('제목이나 이메일로 검색...')).toBeFocused();
    for (const bar of bars(page)) await expect(bar).toBeVisible();

    await page.setViewportSize(WITH_KEYBOARD);
    for (const bar of bars(page)) await expect(bar).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByTestId('add-account-inline')).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => window.scrollTo(0, 0));

    await page.setViewportSize(FULL);
    for (const bar of bars(page)) await expect(bar).toBeVisible();
  });

  test('입력 중이 아닐 때 화면이 작아지면 하단 막대를 그대로 둔다', async ({ page }) => {
    await page.setViewportSize(WITH_KEYBOARD);
    for (const bar of bars(page)) await expect(bar).toBeVisible();
  });
});
