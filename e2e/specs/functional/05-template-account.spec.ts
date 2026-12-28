import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage, AccountListPage } from '../../pages/HomePage';
import { TemplateListPage, TemplateEditPage } from '../../pages/TemplatePages';

test.describe('템플릿으로 계정 생성 (Template to Account)', () => {
  let homePage: HomePage;
  let accountListPage: AccountListPage;
  let templateListPage: TemplateListPage;
  let templateEditPage: TemplateEditPage;

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());

    homePage = new HomePage(page);
    accountListPage = new AccountListPage(page);
    templateListPage = new TemplateListPage(page);
    templateEditPage = new TemplateEditPage(page);

    await homePage.createFile('test-template-account', true, TEST_PIN);
  });

  test('새 템플릿 생성 → 해당 템플릿으로 계정 생성 → 저장 → 상세에서 필드 값 검증', async ({ page }) => {
    await accountListPage.clickSettings();
    await templateListPage.goto();
    await templateListPage.createTemplate();

    await templateEditPage.setName('신용카드');
    await templateEditPage.addField({ type: 'text', label: '카드번호' });
    await templateEditPage.addField({ type: 'date', label: '만료일' });
    await templateEditPage.addField({ type: 'number', label: 'CVC' });
    await templateEditPage.addField({ type: 'select', label: '카드사', options: ['Visa', 'Mastercard', 'Amex'] });
    await templateEditPage.save();

    await accountListPage.goto();

    await accountListPage.addAccount();
    await page.getByRole('dialog').filter({ hasText: '템플릿 선택' }).getByRole('button', { name: '신용카드' }).click();
    await page.waitForURL('**/accounts/new**', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });

    const fieldEditors = page.getByTestId('account-field-editor');
    await expect(fieldEditors).toHaveCount(4);
    await expect(fieldEditors.nth(0)).toHaveAttribute('data-field-label', '카드번호');
    await expect(fieldEditors.nth(1)).toHaveAttribute('data-field-label', '만료일');
    await expect(fieldEditors.nth(2)).toHaveAttribute('data-field-label', 'CVC');
    await expect(fieldEditors.nth(3)).toHaveAttribute('data-field-label', '카드사');

    await page.getByLabel('제목').fill('테스트 카드');
    await page.getByRole('button', { name: /자동완성 설정/ }).click();
    await page.fill('input[placeholder="https://www.example.com/login"]', 'https://test.com');

    await fieldEditors.nth(0).locator('input[placeholder="입력하세요"]').fill('1111 2222 3333 4444');
    await fieldEditors.nth(1).locator('input[type="date"]').fill('2025-12-31');
    await fieldEditors.nth(2).locator('input[type="number"]').fill('123');
    await fieldEditors.nth(3).locator('select[data-field-value="true"]').selectOption('Visa');

    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('button', { name: '수정', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.waitForURL(/\/accounts$/, { timeout: 5000 });
    await page.waitForLoadState('networkidle');
    await accountListPage.expectAccountCount(1);
    await accountListPage.clickAccount('테스트 카드');

    const detail = page.getByRole('dialog', { name: '테스트 카드' });
    await expect(detail.getByRole('heading', { name: '테스트 카드', exact: true })).toBeVisible();
    await expect(detail.getByText('1111 2222 3333 4444', { exact: true })).toBeVisible();
    await expect(detail.getByText('2025-12-31', { exact: true })).toBeVisible();
    await expect(detail.getByText('123', { exact: true })).toBeVisible();
    await expect(detail.getByText('Visa', { exact: true })).toBeVisible();
  });
});