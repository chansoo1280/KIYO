import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { seedTestAccountsViaIndexedDB } from '../../utils/test-data-seed-indexeddb';

test.describe('하단 탐색과 상태 줄의 터치', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await seedTestAccountsViaIndexedDB(page, { accountCount: 20 });
  });

  test('파일명과 자동잠금 줄의 빈 곳을 눌러도 뒤의 계정이 열리지 않는다', async ({ page }) => {
    const strip = page.getByTestId('vault-status-strip');
    await expect(strip).toBeVisible();
    const box = (await strip.boundingBox())!;

    for (const ratio of [0.02, 0.5, 0.7, 0.98]) {
      await page.touchscreen.tap(box.x + box.width * ratio, box.y + box.height / 2);
    }

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/accounts$/);
  });

  test('하단 탐색과 상태 줄이 덮는 모든 지점은 목록으로 새지 않는다', async ({ page }) => {
    const nav = (await page.getByRole('navigation', { name: '하단 탐색' }).boundingBox())!;
    const leaks = await page.evaluate((top) => {
      const covers = [document.querySelector('nav[aria-label="하단 탐색"]'), document.querySelector('[data-testid="vault-status-strip"]')];
      const points: string[] = [];
      for (let y = Math.ceil(top) + 1; y < window.innerHeight; y += 3) {
        for (let x = 1; x < window.innerWidth; x += 7) {
          const hit = document.elementFromPoint(x, y);
          if (!covers.some(cover => cover?.contains(hit))) points.push(`${x},${y}`);
        }
      }
      return points;
    }, nav.y);

    expect(leaks).toEqual([]);
  });
});
