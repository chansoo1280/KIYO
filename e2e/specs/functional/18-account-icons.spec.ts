import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { createVault } from '../../utils/vault-creation';
import { ACCOUNT_LIST_URL } from '../../utils/account-helpers';
import { AccountListPage } from '../../pages/HomePage';

async function openAccountEdit(page: Page, accountName: string) {
  const list = new AccountListPage(page);
  await list.clickAccount(accountName);
  await page.waitForURL(/\/accounts\/\d+$/, { timeout: 5000 });
  await page.getByRole('button', { name: '수정', exact: true }).click();
  await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });
}

async function selectTemplate(page: Page, templateName: string) {
  const dialog = page.getByRole('dialog').filter({ hasText: '템플릿 선택' });
  await expect(dialog).toBeVisible({ timeout: 5000 });
  await dialog.getByRole('button', { name: templateName }).click();
  await page.waitForURL(/\/accounts\/new/, { timeout: 10000 });
  await page.waitForLoadState('networkidle');
}

test.describe('계정 서비스 아이콘 (FR-15)', () => {
  const externalRequests: string[] = [];

  test.beforeEach(async ({ page }) => {
    externalRequests.length = 0;
    page.on('request', (request) => {
      const url = request.url();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        if (!url.includes('localhost') && !url.includes('127.0.0.1')) {
          externalRequests.push(url);
        }
      }
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await createVault(page, { fileName: 'icon-test' });
  });

  test.afterEach(() => {
    if (externalRequests.length > 0) {
      throw new Error(`외부 네트워크 요청 감지됨: ${externalRequests.join(', ')}`);
    }
  });

  test('프리셋으로 계정 생성 시 목록·상세에 서비스 아이콘이 자동으로 보인다 (시나리오 1)', async ({ page }) => {
    const list = new AccountListPage(page);

    await list.addAccount();
    await selectTemplate(page, '로그인');

    await page.getByLabel('제목').fill('GitHub');

    await page.getByRole('button', { name: '자동완성 설정' }).click();
    await page.getByRole('button', { name: '자주 쓰는 사이트에서 선택' }).click();
    await expect(page.getByRole('dialog').filter({ hasText: '사이트 선택' })).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: 'GitHub' }).click();
    await page.getByRole('button', { name: '선택 완료' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 10000 });

    await expect(page.getByRole('heading', { name: 'GitHub', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });

    const accountItem = list.accountItems.filter({ hasText: 'GitHub' }).first();
    await expect(accountItem.getByRole('img', { name: 'GitHub 아이콘' })).toBeVisible();

    await list.clickAccount('GitHub');
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 5000 });
    const header = page.getByRole('dialog').locator('header');
    await expect(header.getByRole('img', { name: 'GitHub 아이콘' })).toBeVisible();
  });

  test('직접 아이콘 변경 → 자동으로 되돌리기 (시나리오 2)', async ({ page }) => {
    const list = new AccountListPage(page);

    await list.addAccount();
    await selectTemplate(page, '로그인');
    await page.getByLabel('제목').fill('GitHub');
    await page.getByRole('button', { name: '자동완성 설정' }).click();
    await page.getByRole('button', { name: '자주 쓰는 사이트에서 선택' }).click();
    await expect(page.getByRole('dialog').filter({ hasText: '사이트 선택' })).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: 'GitHub' }).click();
    await page.getByRole('button', { name: '선택 완료' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'GitHub', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });

    const accountItem = list.accountItems.filter({ hasText: 'GitHub' }).first();
    await expect(accountItem.getByRole('img', { name: 'GitHub 아이콘' })).toBeVisible();

    await openAccountEdit(page, 'GitHub');
    await page.getByRole('button', { name: '아이콘 변경' }).click();
    await expect(page.getByRole('dialog').filter({ hasText: '아이콘 선택' })).toBeVisible({ timeout: 5000 });

    await page.getByRole('button', { name: '은행' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 10000 });

    await expect(page.getByRole('heading', { name: 'GitHub', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });

    const updatedItem = list.accountItems.filter({ hasText: 'GitHub' }).first();
    await expect(updatedItem.getByRole('img', { name: '은행 아이콘' })).toBeVisible();
    await expect(updatedItem.getByRole('img', { name: 'GitHub 아이콘' })).not.toBeVisible();

    await openAccountEdit(page, 'GitHub');
    await page.getByRole('button', { name: '아이콘 변경' }).click();
    await expect(page.getByRole('dialog').filter({ hasText: '아이콘 선택' })).toBeVisible({ timeout: 5000 });

    await page.getByRole('dialog').getByRole('button', { name: '자동', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'GitHub', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });

    const revertedItem = list.accountItems.filter({ hasText: 'GitHub' }).first();
    await expect(revertedItem.getByRole('img', { name: 'GitHub 아이콘' })).toBeVisible();
    await expect(revertedItem.getByRole('img', { name: '은행 아이콘' })).not.toBeVisible();

    await list.clickAccount('GitHub');
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 5000 });
    const header = page.getByRole('dialog').locator('header');
    await expect(header.getByRole('img', { name: 'GitHub 아이콘' })).toBeVisible();
  });
});
