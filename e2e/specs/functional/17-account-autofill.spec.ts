import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { createVault } from '../../utils/vault-creation';
import { createAccount, ACCOUNT_DETAIL_URL } from '../../utils/account-helpers';
import { AccountListPage } from '../../pages/HomePage';
import { TemplateListPage, TemplateEditPage } from '../../pages/TemplatePages';

test.describe('계정별 자동완성 사용 여부 (FR-12)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
  });

  test('계정 생성 → 편집 → 자동완성 사용 끄기 → 저장 → 다시 편집해도 꺼짐 → 켜면 값 보존', async ({ page }) => {
    await createVault(page, { fileName: 'test-autofill-enabled' });

    const accountListPage = new AccountListPage(page);

    await createAccount(
      page,
      {
        title: 'Autofill Test Account',
        url: 'https://example.com',
        username: 'testuser',
        password: 'TestPass123!',
        note: 'Test note',
      },
      '로그인'
    );

    await accountListPage.clickAccount('Autofill Test Account');

    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });

    await page.getByRole('button', { name: /자동완성 설정/ }).click();

    const switchEl = page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    await expect(switchEl).toHaveAttribute('aria-checked', 'true');

    await switchEl.click();
    await expect(switchEl).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toBeHidden();
    await expect(page.getByText(/설정 > 비밀번호 자동완성에서 '동기화'/)).toBeVisible();

    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });
    await expect(page.getByTestId('account-autofill-info')).toContainText('꺼짐');

    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });

    await page.getByRole('button', { name: /자동완성 설정/ }).click();

    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'false');

    await page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ }).click();
    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toBeVisible();
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toHaveValue('https://example.com');
    await page.getByLabel('안드로이드 패키지명 (자동완성용)').fill('com.example.app');
    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });
    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });
    await page.getByRole('button', { name: /자동완성 설정/ }).click();
    await expect(page.getByLabel('안드로이드 패키지명 (자동완성용)')).toHaveValue('com.example.app');
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });
    const autofillInfo = page.getByTestId('account-autofill-info');
    await expect(autofillInfo).toContainText('켜짐');
    await expect(autofillInfo).toContainText('example.com');
    await expect(autofillInfo).toContainText('com.example.app');
  });

  test('템플릿 자동완성 사용 기본값 끄기 → 새 계정 스위치도 꺼짐', async ({ page }) => {
    await createVault(page, { fileName: 'test-template-autofill' });

    const accountListPage = new AccountListPage(page);
    const templateListPage = new TemplateListPage(page);
    const templateEditPage = new TemplateEditPage(page);

    const settingsTab = page.locator('button[aria-label="설정"]').first();
    await settingsTab.waitFor({ state: 'visible', timeout: 10000 });
    await settingsTab.click();
    await page.waitForLoadState('networkidle');
    await templateListPage.goto();

    await templateListPage.createTemplate();

    await templateEditPage.setName('테스트 템플릿');
    await templateEditPage.addField({ type: 'text', label: '아이디/이메일' });
    const templateSwitch = page.getByRole('switch', { name: /^자동완성 사용 기본값 (켜짐|꺼짐)$/ });
    await templateSwitch.click();
    await expect(templateSwitch).toHaveAttribute('aria-checked', 'false');
    await templateEditPage.save();

    await accountListPage.addAccount();
    await accountListPage.selectTemplate('테스트 템플릿');

    await page.getByRole('button', { name: /자동완성 설정/ }).click();

    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'false');
  });
});
