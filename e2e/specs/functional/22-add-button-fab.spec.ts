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

test('템플릿 추가 버튼은 저장 버튼과 높이와 모서리가 같은 정사각형이다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await clearIndexedDB(page);
  await page.evaluate(() => localStorage.clear());
  await seedTestAccountsViaIndexedDB(page, { accountCount: 1 });

  const shape = (name: string) => page.getByRole('button', { name, exact: true }).evaluate((button) => {
    const { width, height } = button.getBoundingClientRect();
    return { width, height, radius: getComputedStyle(button).borderRadius };
  });
  await page.getByRole('button', { name: '템플릿', exact: true }).click();
  await expect(page.getByRole('heading', { name: '템플릿 관리' })).toBeVisible();
  const add = await shape('템플릿 추가');
  await page.getByRole('button', { name: '템플릿 추가', exact: true }).click();
  await expect(page.getByRole('heading', { name: '새 템플릿' })).toBeVisible();
  const save = await shape('저장');

  expect(add.width).toBe(add.height);
  expect(add.height).toBe(save.height);
  expect(add.radius).toBe(save.radius);
});
