import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { createVault } from '../../utils/vault-creation';
import {
  createAccount,
  fillDynamicField,
  fillFixedField,
  ACCOUNT_DETAIL_URL,
  ACCOUNT_LIST_URL,
} from '../../utils/account-helpers';

const accountCards = (page: Page) => page.locator('article[role="button"]');

const openAccount = (page: Page, title: string) =>
  accountCards(page).filter({ hasText: title }).getByText(title, { exact: true }).click();

test.describe('계정 CRUD (Account CRUD)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
  });

  test.describe('계정 생성 (Create)', () => {
    test('계정 생성 버튼 클릭 → 필수 필드 입력 → 저장 → 리스트에 표시', async ({ page }) => {
      await createVault(page, { fileName: 'test-account-crud' });

      await page.getByRole('button', { name: /Add account|계정 추가/ }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
      await page.getByRole('dialog').filter({ hasText: '템플릿 선택' }).getByRole('button', { name: '로그인' }).click();

      await page.waitForURL('**/accounts/new**', { timeout: 10000 });
      await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });

      await fillFixedField(page, '제목', 'Test Account');
      await fillFixedField(page, '웹사이트 URL (자동완성용)', 'https://example.com');
      await fillDynamicField(page, '아이디/이메일', 'testuser');
      await fillDynamicField(page, '비밀번호', 'TestPass123!');
      await fillDynamicField(page, '메모', 'Test note');

      await page.getByRole('button', { name: '저장' }).click();

      await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });

      await expect(page.getByRole('button', { name: '수정', exact: true })).toBeVisible();

      await page.getByRole('button', { name: '닫기' }).click();
      await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });

      await expect(accountCards(page)).toHaveCount(1);
      await expect(accountCards(page).filter({ hasText: 'Test Account' })).toBeVisible();
    });
  });

  test.describe('계정 조회 (Read)', () => {
    test.beforeEach(async ({ page }) => {
      await createVault(page, { fileName: 'test-read-account' });
      await createAccount(
        page,
        {
          title: 'Read Test Account',
          url: 'https://readtest.com',
          username: 'readuser',
          password: 'ReadPass456!',
          note: 'Read test note',
        },
        '로그인',
      );
    });

    test('계정 클릭 → 상세 페이지에서 모든 필드 값 확인', async ({ page }) => {
      await openAccount(page, 'Read Test Account');
      await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 5000 });

      const sheet = page.getByRole('dialog', { name: 'Read Test Account' });
      await expect(sheet.getByText('Read Test Account')).toBeVisible();
      await expect(sheet.getByText('readuser')).toBeVisible();
      await expect(sheet.getByText('Read test note')).toBeVisible();
      await expect(sheet.getByText('••••••••')).toBeVisible();
      await expect(page.getByText('ReadPass456!')).toHaveCount(0);
    });

    test('비밀번호 표시/숨기기 토글 동작', async ({ page }) => {
      await openAccount(page, 'Read Test Account');
      await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 5000 });

      await expect(page.getByText('ReadPass456!')).toHaveCount(0);

      await page.getByRole('button', { name: '비밀번호 보이기' }).click();
      await expect(page.getByText('ReadPass456!')).toBeVisible();

      await page.getByRole('button', { name: '비밀번호 숨기기' }).click();
      await expect(page.getByText('ReadPass456!')).toHaveCount(0);
      await expect(page.getByText('••••••••')).toBeVisible();
    });

    test('검색한 계정 상세 시트 닫기 및 브라우저 뒤로 가기는 검색과 행 포커스를 유지한다', async ({ page }) => {
      await page.getByRole('button', { name: 'Search' }).click();
      const input = page.getByPlaceholder('제목이나 이메일로 검색...');
      await expect(input).toBeFocused();
      await input.fill('Read Test');
      const row = page.locator('article[data-account-row-id]').filter({ hasText: 'Read Test Account' });
      await row.click();
      const sheet = page.getByRole('dialog', { name: 'Read Test Account' });
      await expect(sheet).toBeVisible();
      await expect(input).toHaveValue('Read Test');
      await sheet.getByRole('button', { name: '닫기' }).click();
      await expect(sheet).toBeHidden();
      await expect(row).toBeFocused();
      await expect(input).toHaveValue('Read Test');
      await row.click();
      await expect(sheet).toBeVisible();
      await page.goBack();
      await expect(sheet).toBeHidden();
      await expect(input).toHaveValue('Read Test');
      await expect(row).toBeFocused();
    });
  });

  test.describe('계정 수정 (Update)', () => {
    test.beforeEach(async ({ page }) => {
      await createVault(page, { fileName: 'test-update-account' });
      await createAccount(
        page,
        {
          title: 'Original Account',
          url: 'https://original.com',
          username: 'originaluser',
          password: 'OriginalPass123!',
          note: 'Original note',
        },
        '로그인',
      );
    });

    test('계정 상세에서 편집 클릭 → 필드 수정 후 저장 → 변경사항 반영', async ({ page }) => {
      await openAccount(page, 'Original Account');
      await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 5000 });

      await page.getByRole('button', { name: '수정', exact: true }).click();
      await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });

      await fillFixedField(page, '제목', 'Updated Account');
      await fillFixedField(page, '웹사이트 URL (자동완성용)', 'https://updated.com');
      await fillDynamicField(page, '아이디/이메일', 'updateduser');
      await fillDynamicField(page, '비밀번호', 'UpdatedPass789!');
      await fillDynamicField(page, '메모', 'Updated note');

      await page.getByRole('button', { name: '저장' }).click();
      await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });

      const sheet = page.getByRole('dialog', { name: 'Updated Account' });
      await expect(sheet.getByText('updateduser')).toBeVisible();
      await expect(sheet.getByText('Updated note')).toBeVisible();
      await page.getByRole('button', { name: '비밀번호 보이기' }).click();
      await expect(page.getByText('UpdatedPass789!')).toBeVisible();

      await expect(page.getByRole('button', { name: '수정', exact: true })).toBeVisible();

      await page.getByRole('button', { name: '닫기' }).click();
      await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });

      await expect(accountCards(page)).toHaveCount(1);
      await expect(accountCards(page).filter({ hasText: 'Updated Account' })).toBeVisible();
      await expect(accountCards(page).filter({ hasText: 'Original Account' })).toHaveCount(0);
    });
  });

  test.describe('계정 삭제 (Delete)', () => {
    test.beforeEach(async ({ page }) => {
      await createVault(page, { fileName: 'test-delete-account' });
      await createAccount(
        page,
        { title: 'Keep Account', url: 'https://keep.com', username: 'keepuser', password: 'KeepPass123!', note: 'keep' },
        '로그인',
      );
      await createAccount(
        page,
        { title: 'Delete Test Account', url: 'https://delete.com', username: 'deleteuser', password: 'DeletePass123!', note: 'delete' },
        '로그인',
      );
      await openAccount(page, 'Delete Test Account');
      await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 5000 });
    });

    test('상세 화면에서 삭제 버튼 → 확인 모달에서 "삭제" 클릭 → 리스트에서 사라짐', async ({ page }) => {
      await page.locator('button:has-text("삭제")').first().click();
      await page.getByRole('dialog', { name: '계정 삭제' }).getByRole('button', { name: '삭제' }).click({ timeout: 5000 });

      await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });

      await expect(accountCards(page).filter({ hasText: 'Keep Account' })).toBeVisible();
      await expect(accountCards(page)).toHaveCount(1);
      await expect(accountCards(page).filter({ hasText: 'Delete Test Account' })).toHaveCount(0);

      await page.reload();
      await page.waitForURL('**/auth', { timeout: 10000 });
      await page.fill('input[type="password"]', '1234');
      await page.getByRole('button', { name: '확인' }).click();
      await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });
      await expect(accountCards(page).filter({ hasText: 'Keep Account' })).toBeVisible();
      await expect(accountCards(page)).toHaveCount(1);
    });
  });
});
