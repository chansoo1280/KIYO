import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';

test.describe('오류 기록', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
  });

  test('기록이 없으면 볼트 목록에 링크가 없고, 직접 열면 빈 상태를 보인다', async ({ page }) => {
    await page.goto('/home');
    await expect(page.getByRole('button', { name: '파일 만들기' })).toBeVisible();
    await expect(page.getByRole('link', { name: '오류 기록' })).toHaveCount(0);
    await page.goto('/error-log');
    await expect(page.getByText('기록된 오류가 없습니다.')).toBeVisible();
    await expect(page.getByRole('button', { name: '메일로 보내기' })).toBeDisabled();
  });

  test('처리되지 않은 오류가 기록되고 지울 수 있다', async ({ page }) => {
    await page.goto('/home');
    await page.evaluate(() => {
      void Promise.reject(Object.assign(new Error('KIYO_CANARY_e2e'), { code: 'FILE_READ_FAILED' }));
    });
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('kiyo_error_log') ?? ''))
      .toContain('FILE_READ_FAILED');

    await page.getByRole('link', { name: '오류 기록' }).click();
    const report = page.getByTestId('error-log-report');
    await expect(report).toContainText('FILE_READ_FAILED (unhandled-rejection) x1');
    await expect(report).not.toContainText('KIYO_CANARY_e2e');

    await page.getByRole('button', { name: '기록 지우기' }).click();
    await page.getByRole('button', { name: '지우기', exact: true }).click();
    await expect(page.getByText('기록된 오류가 없습니다.')).toBeVisible();

    await page.getByRole('button', { name: '뒤로 가기' }).first().click();
    await page.waitForURL(/\/(home)?$/);
    await expect(page.getByRole('link', { name: '오류 기록' })).toHaveCount(0);
  });
});
