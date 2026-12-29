import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { seedTestAccountsViaIndexedDB } from '../../utils/test-data-seed-indexeddb';

test.describe('AccountList add button and FAB', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await seedTestAccountsViaIndexedDB(page, { accountCount: 20 });
  });

  const scrollInlineButtonTopTo = async (
    page: import('@playwright/test').Page,
    offsetFromViewportBottom: number,
  ) => {
    await page.evaluate((offset) => {
      const button = document.querySelector('[data-testid="add-account-inline"]');
      if (!button) throw new Error('inline add button not found');
      const top = button.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top - (window.innerHeight - offset));
    }, offsetFromViewportBottom);
  };

  test('FAB stays visible while the inline button is behind the bottom navigation', async ({
    page,
  }) => {
    const nav = page.getByRole('navigation', { name: '하단 탐색' });
    const navBox = await nav.boundingBox();
    if (!navBox) throw new Error('bottom navigation not rendered');
    const viewportHeight = page.viewportSize()!.height;
    const navOffset = viewportHeight - navBox.y;
    const fab = page.locator('button[aria-label="Add account"]');

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(fab).toBeHidden();

    await scrollInlineButtonTopTo(page, navOffset + 20);
    await expect(fab).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(fab).toBeHidden();

    await scrollInlineButtonTopTo(page, navOffset - 10);
    await expect(fab).toBeVisible();
  });

  test('FAB hides once the inline button is fully above the bottom navigation', async ({
    page,
  }) => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const inline = page.getByTestId('add-account-inline');
    await expect(inline).toBeInViewport({ ratio: 1 });
    await expect(page.locator('button[aria-label="Add account"]')).toBeHidden();
  });
});

test('템플릿 추가 버튼과 아이콘은 계정 추가 버튼과 크기가 같다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await clearIndexedDB(page);
  await page.evaluate(() => localStorage.clear());
  await seedTestAccountsViaIndexedDB(page, { accountCount: 20 });

  const sizes = (name: string) => page.getByRole('button', { name, exact: true }).evaluate((button) => {
    const box = button.getBoundingClientRect();
    const icon = button.querySelector('svg')!.getBoundingClientRect();
    return { button: [box.width, box.height], icon: [icon.width, icon.height] };
  });
  const accountAdd = await sizes('Add account');
  await page.getByRole('button', { name: '템플릿', exact: true }).click();
  await expect(page.getByRole('heading', { name: '템플릿 관리' })).toBeVisible();

  expect(await sizes('템플릿 추가')).toEqual(accountAdd);
});
