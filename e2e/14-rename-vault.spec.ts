import { test, expect, type Page } from '@playwright/test';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { TEST_PIN } from './fixtures/test-data';
import { createVault } from './utils/vault-creation';
import { createAccount, ACCOUNT_LIST_URL, HOME_URL } from './utils/account-helpers';

/**
 * 설정 > "파일 이름 변경" (docs/plans/2026-12-04-vault-rename.md)
 * - Security 섹션에서 PIN 행 바로 위에 있다.
 * - PIN을 다시 묻지 않는다.
 * - 같은 이름의 파일이 있으면 막고 안내한다.
 */

async function dbFileNames(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const req = indexedDB.open('kiyo-db');
    return new Promise<string[]>((resolve, reject) => {
      req.onsuccess = () => {
        const all = req.result.transaction('files', 'readonly').objectStore('files').getAll();
        all.onsuccess = () => resolve((all.result as Array<{ fileName: string }>).map((f) => f.fileName).sort());
        all.onerror = () => reject(all.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
}

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.waitForURL('**/settings', { timeout: 5000 });
  await expect(page.getByTestId('settings-rename-vault')).toBeVisible({ timeout: 5000 });
}

async function openRenameDialog(page: Page) {
  await page.getByTestId('settings-rename-vault').click();
  const dialog = page.getByRole('dialog').filter({ hasText: '파일 이름 변경' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('파일 이름 변경', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
  });

  test('"파일 이름 변경" 행은 Security 섹션에서 PIN 행 바로 위에 있다', async ({ page }) => {
    await createVault(page, { fileName: 'order-check' });
    await openSettings(page);

    const renameRow = page.getByTestId('settings-rename-vault').locator('xpath=ancestor::div[contains(@class,"justify-between")][1]');
    await expect(renameRow).toContainText('파일 이름 변경');
    const nextRow = renameRow.locator('xpath=following-sibling::*[1]');
    await expect(nextRow).toContainText('PIN');
    await expect(nextRow.getByRole('button')).toHaveText(/변경|설정/);
  });

  test('암호화 파일 이름을 바꾸면 목록·잠금 화면에 새 이름이 보이고, 같은 PIN으로 데이터가 그대로 열린다', async ({ page }) => {
    await createVault(page, { fileName: 'before-rename' });
    await createAccount(page, {
      title: 'Rename Keep',
      url: 'https://example.com',
      username: 'keep@example.com',
      password: 'keep-pass-1',
      note: '',
    });

    await openSettings(page);
    const dialog = await openRenameDialog(page);
    const input = dialog.getByTestId('vault-rename-input');
    await expect(input).toHaveValue('before-rename');
    // PIN 입력란이 없다
    await expect(dialog.locator('input[type="password"]')).toHaveCount(0);

    await input.fill('after-rename');
    await dialog.getByRole('button', { name: '변경' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('파일 이름이 변경되었습니다.')).toBeVisible();

    expect(await dbFileNames(page)).toEqual(['after-rename.json']);

    // 새로고침 → 잠금 화면에 새 이름, 같은 PIN으로 열림
    await page.reload();
    await page.waitForURL('**/auth', { timeout: 10000 });
    await expect(page.getByText('after-rename.json').first()).toBeVisible();
    await page.fill('input[type="password"]', TEST_PIN);
    await page.getByRole('button', { name: '확인' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });
    await expect(page.locator('article[role="button"]').filter({ hasText: 'Rename Keep' })).toBeVisible();

    // Home 목록에도 새 이름만 있다
    await openSettings(page);
    await page.locator('text=파일변경').locator('..').locator('button:has-text("이동")').click();
    await page.waitForURL(HOME_URL, { timeout: 5000 });
    await expect(page.getByTestId('file-list-item')).toHaveCount(1);
    await expect(page.getByText('after-rename.json')).toBeVisible();
  });

  test('같은 이름의 파일이 있거나 사용할 수 없는 문자를 넣으면 변경 버튼이 막힌다', async ({ page }) => {
    await createVault(page, { fileName: 'already-here', encrypted: false });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await createVault(page, { fileName: 'mine', encrypted: false });

    await openSettings(page);
    const dialog = await openRenameDialog(page);
    const input = dialog.getByTestId('vault-rename-input');
    const submit = dialog.getByRole('button', { name: '변경' });

    // 이름 그대로면 비활성
    await expect(submit).toBeDisabled();

    await input.fill('already-here');
    await expect(dialog.getByTestId('vault-rename-error')).toHaveText('이미 같은 이름의 파일이 있습니다.');
    await expect(submit).toBeDisabled();

    await input.fill('bad/name');
    await expect(dialog.getByTestId('vault-rename-error')).toBeVisible();
    await expect(submit).toBeDisabled();

    // 취소하면 아무것도 바뀌지 않는다
    await dialog.getByRole('button', { name: '취소' }).click();
    expect(await dbFileNames(page)).toEqual(['already-here.json', 'mine.json']);
  });
});
