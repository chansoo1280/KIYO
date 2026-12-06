import { test, expect } from '@playwright/test';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { createVault } from './utils/vault-creation';
import { createAccount, ACCOUNT_DETAIL_URL } from './utils/account-helpers';
import { AccountListPage } from './pages/HomePage';
import { TemplateListPage, TemplateEditPage } from './pages/TemplatePages';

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

    // createAccount는 목록 페이지로 끝나므로, 계정 클릭 → 상세 페이지
    await accountListPage.clickAccount('Autofill Test Account');

    // 상세 페이지에서 편집 클릭
    await page.getByRole('button', { name: '수정' }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });

    const switchEl = page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ });
    await expect(switchEl).toHaveAttribute('aria-checked', 'true');

    // 스위치 끄기
    await switchEl.click();
    await expect(switchEl).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toBeHidden();
    await expect(page.getByText(/설정 > 자동완성에서 '동기화'/)).toBeVisible();

    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });

    // 다시 편집 → 스위치가 꺼져 있음
    await page.getByRole('button', { name: '수정' }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });

    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'false');

    // 켜기 → 값 보존 확인
    await page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ }).click();
    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toBeVisible();
    await expect(page.getByLabel('웹사이트 URL (자동완성용)')).toHaveValue('https://example.com');
    // 패키지명 입력 후 저장
    await page.getByLabel('안드로이드 패키지명 (자동완성용)').fill('com.example.app');
    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });
    // 다시 편집 → 값 보존 확인
    await page.getByRole('button', { name: '수정' }).click();
    await page.waitForURL(/\/accounts\/\d+\/edit$/, { timeout: 5000 });
    await expect(page.getByLabel('안드로이드 패키지명 (자동완성용)')).toHaveValue('com.example.app');
  });

  test('템플릿 자동완성 사용 기본값 끄기 → 새 계정 스위치도 꺼짐', async ({ page }) => {
    await createVault(page, { fileName: 'test-template-autofill' });

    const accountListPage = new AccountListPage(page);
    const templateListPage = new TemplateListPage(page);
    const templateEditPage = new TemplateEditPage(page);

    const settingsTab = page.locator('button[aria-label="Settings"]').first();
    await settingsTab.waitFor({ state: 'visible', timeout: 10000 });
    await settingsTab.click();
    await page.waitForLoadState('networkidle');
    await templateListPage.goto();

    await templateListPage.createTemplate();

    // 템플릿 이름 입력
    await templateEditPage.setName('테스트 템플릿');
    // 템플릿 저장 시 최소 1개 필드 필요
    await templateEditPage.addField({ type: 'text', label: '아이디/이메일' });
    // 자동완성 사용 기본값 끄기
    const templateSwitch = page.getByRole('switch', { name: /^자동완성 사용 기본값 (켜짐|꺼짐)$/ });
    await templateSwitch.click();
    await expect(templateSwitch).toHaveAttribute('aria-checked', 'false');
    await templateEditPage.save();

    // 그 템플릿으로 새 계정 생성
    await accountListPage.addAccount();
    await accountListPage.selectTemplate('테스트 템플릿');

    await expect(page.getByRole('switch', { name: /^자동완성 사용 (켜짐|꺼짐)$/ })).toHaveAttribute('aria-checked', 'false');
  });
});
