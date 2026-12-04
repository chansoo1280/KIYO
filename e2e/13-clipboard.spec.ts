import { test, expect, type Page } from '@playwright/test';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { createVault } from './utils/vault-creation';
import { createAccount } from './utils/account-helpers';

/**
 * 복사한 민감 값(비밀번호)은 30초 뒤 클립보드에서 지워져야 한다.
 * (잠금 시 즉시 삭제는 웹에서 재현할 방법이 없다: 복사 클릭이 자동잠금 타이머를 다시 시작시킨다.)
 * 웹에서는 KiyoClipboardWeb 폴백이 같은 동작을 한다 (Android 네이티브는 ClipboardE2ETest가 검증).
 */
const readClipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test.describe('클립보드 자동 삭제 (Clipboard clear)', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.install();
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());

    await createVault(page, { fileName: 'test-clipboard' });
    await createAccount(page, {
      title: 'Clipboard Account',
      url: 'https://clip.example.com',
      username: 'clipuser',
      password: 'ClipPass123!',
      note: 'clip',
    });
  });

  test('리스트에서 비밀번호 복사 → 30초 뒤 클립보드가 비워진다', async ({ page }) => {
    await page.locator('button[aria-label="비밀번호 복사"]').click();
    await expect.poll(() => readClipboard(page)).toBe('ClipPass123!');

    await page.clock.runFor(29_000);
    expect(await readClipboard(page)).toBe('ClipPass123!');

    await page.clock.runFor(2_000);
    await expect.poll(() => readClipboard(page)).toBe('');
  });

  test('복사 후 다시 다른 값을 복사하면 타이머가 새로 시작된다', async ({ page }) => {
    await page.locator('button[aria-label="비밀번호 복사"]').click();
    await expect.poll(() => readClipboard(page)).toBe('ClipPass123!');

    await page.clock.runFor(20_000);
    await page.locator('button[aria-label="이메일 복사"]').click();
    await expect.poll(() => readClipboard(page)).toBe('clipuser');

    // 첫 복사 기준 31초 — 두 번째 복사 기준으로는 11초라 아직 남아 있어야 한다
    await page.clock.runFor(11_000);
    expect(await readClipboard(page)).toBe('clipuser');

    await page.clock.runFor(20_000);
    await expect.poll(() => readClipboard(page)).toBe('');
  });
});
