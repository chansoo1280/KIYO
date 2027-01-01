import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN, WRONG_PIN } from '../../fixtures/test-data';
import { createVault } from '../../utils/vault-creation';

test.describe('PIN 언락 (PIN Unlock)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
  });

  test('올바른 PIN으로 기존 볼트 잠금 해제 후 홈 화면(/accounts) 진입', async ({ page }) => {
    await createVault(page, { fileName: 'test-unlock-vault' });

    await page.reload();
    await page.waitForLoadState('networkidle');

    await page.waitForURL('**/auth', { timeout: 10000 });
    await expect(page.locator('input[type="password"]')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('PIN 번호', { exact: true })).toBeVisible();

    await page.fill('input[type="password"]', TEST_PIN);
    await page.getByRole('button', { name: '확인' }).click();

    await page.waitForURL('**/accounts', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    const accountListContainer = page.locator('main.min-h-svh').first();
    await expect(accountListContainer).toBeVisible({ timeout: 5000 });
    await expect(page.getByText('계정이 없습니다.')).toBeVisible();
    await expect(page.locator('article[role="button"]')).toHaveCount(0);
  });

  test('잘못된 PIN 입력 시 입력 초기화, 오류·잠금 유지 및 재입력', async ({ page }) => {
    await createVault(page, { fileName: 'test-wrong-pin-vault' });

    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForURL('**/auth', { timeout: 10000 });

    const pin = page.getByLabel('PIN 번호', { exact: true });
    await pin.fill(WRONG_PIN);
    await page.getByRole('button', { name: '확인' }).click();

    await expect(page.getByRole('alert')).toContainText('PIN 번호가 올바르지 않습니다.');
    await expect(page).toHaveURL(/\/auth/);
    await expect(pin).toBeVisible();
    await expect(pin).toHaveValue('');

    // No manual deletion: type a new PIN into the cleared field.
    await pin.pressSequentially(TEST_PIN);
    await page.getByRole('button', { name: '확인' }).click();
    await expect(page.getByText('계정이 없습니다.')).toBeVisible();
  });

  test('PIN 입력 없이 확인 버튼 클릭 시 에러 메시지', async ({ page }) => {
    await createVault(page, { fileName: 'test-empty-pin-vault' });

    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForURL('**/auth', { timeout: 10000 });

    await page.getByRole('button', { name: '확인' }).click();

    await expect(page.locator('[role="alert"]').filter({ hasText: 'PIN은 4자 이상 입력해 주십시오.' })).toBeVisible({ timeout: 5000 });

    await expect(page).toHaveURL(/\/auth/);
  });

  test('비암호화 볼트는 새로고침 후 바로 /accounts 접근 가능 (PIN 불필요)', async ({ page }) => {
    await createVault(page, {
      fileName: 'test-unencrypted-unlock-vault',
      encrypted: false,
    });

    await expect(page).toHaveURL(/\/accounts/);

    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/accounts/);

    const accountListContainer = page.locator('main.min-h-svh').first();
    await expect(accountListContainer).toBeVisible({ timeout: 5000 });
  });
});
