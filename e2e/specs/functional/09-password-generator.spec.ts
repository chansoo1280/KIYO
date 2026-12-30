import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage, AccountListPage } from '../../pages/HomePage';

test.describe('비밀번호 생성기 (Password Generator)', () => {
  let homePage: HomePage;
  let accountListPage: AccountListPage;

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());

    homePage = new HomePage(page);
    accountListPage = new AccountListPage(page);
  });

  test('계정 생성 페이지에서 비밀번호 생성기 열기 → 길이 조절 → 문자 종류 토글 → 생성 → 적용 → 복사', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await homePage.createFile('test-pwd-gen', true, TEST_PIN);
    await page.waitForLoadState('networkidle');

    await accountListPage.addAccount();
    await page.getByRole('button', { name: '로그인' }).click();
    await page.waitForURL('**/accounts/new**', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });

    await page.getByLabel('제목').fill('Test Password Gen');
    await page.getByRole('button', { name: /자동완성 설정/ }).click();
    await page.fill('input[placeholder="https://www.example.com/login"]', 'https://test.com');

    const passwordField = page.locator('input[type="password"]').first();
    await expect(passwordField).toBeVisible();

    const generateButton = page.getByRole('button', { name: '생성' }).first();
    await expect(generateButton).toBeVisible({ timeout: 5000 });
    await generateButton.click();

    await expect(page.getByRole('dialog').filter({ hasText: '비밀번호 생성기' })).toBeVisible({ timeout: 5000 });

    const lengthSlider = page.locator('input[type="range"]');
    await expect(lengthSlider).toBeVisible();
    
    await expect(page.locator('text=길이: 16자')).toBeVisible();

    await lengthSlider.fill('20');
    await expect(page.locator('text=길이: 20자')).toBeVisible();

    const symbolsLabel = page.locator('label:has-text("특수문자")').first();
    await symbolsLabel.click();

    await page.getByRole('button', { name: '새로 생성' }).click();

    await expect(page.locator('text=생성된 비밀번호').first()).toBeVisible({ timeout: 5000 });
    const passwordInput = page.locator('input[readOnly][type="text"]');
    await expect(passwordInput).toBeVisible();
    await expect(passwordInput).toHaveValue(/^[A-Za-z0-9]{20}$/);
    const generatedPassword = await passwordInput.inputValue();


    await page.getByRole('button', { name: '적용' }).click();
    await expect(page.getByRole('dialog').filter({ hasText: '비밀번호 생성기' })).not.toBeVisible({ timeout: 5000 });

    await expect(passwordField).toHaveValue(generatedPassword);

    await generateButton.click();
    await expect(page.getByRole('dialog').filter({ hasText: '비밀번호 생성기' })).toBeVisible({ timeout: 5000 });

    await expect(page.locator('text=생성된 비밀번호').first()).toBeVisible({ timeout: 5000 });
    
    const copyButton = page.locator('button:has-text("복사")').first();
    await expect(copyButton).toBeVisible();
    await copyButton.click();

    await expect(copyButton).toContainText('복사됨');
    const shownPassword = await page.locator('input[readOnly][type="text"]').inputValue();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shownPassword);
    
    await page.getByRole('button', { name: '취소', exact: true }).click();

    await page.getByRole('button', { name: '저장' }).click();
    await page.waitForURL(/\/accounts\/\d+$/, { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('button', { name: '수정', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '닫기' }).click();
    await page.waitForURL(/\/accounts$/, { timeout: 5000 });
    await page.waitForLoadState('networkidle');

    await accountListPage.expectAccountCount(1);
  });

  test('문자 종류 미선택 시 에러 메시지 표시', async ({ page }) => {
    await homePage.createFile('test-pwd-gen-error', true, TEST_PIN);
    await page.waitForLoadState('networkidle');

    await accountListPage.addAccount();
    await page.getByRole('button', { name: '로그인' }).click();
    await page.waitForURL('**/accounts/new**', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });

    const generateButton = page.getByRole('button', { name: '생성' }).first();
    await generateButton.click();
    await expect(page.getByRole('dialog').filter({ hasText: '비밀번호 생성기' })).toBeVisible({ timeout: 5000 });

    const charSetLabels = [
      '영대문자 (A-Z)',
      '영소문자 (a-z)', 
      '숫자 (0-9)',
      '특수문자'
    ];

    for (const label of charSetLabels) {
      const checkboxLabel = page.locator(`label:has-text("${label}")`).first();
      const checkbox = checkboxLabel.locator('input[type="checkbox"]');
      if (await checkbox.isChecked()) {
        await checkboxLabel.click();
      }
    }

    await page.getByRole('button', { name: '새로 생성' }).click();

    await expect(page.locator('text=최소 한 가지 문자 종류를 선택해 주십시오.')).toBeVisible({ timeout: 5000 });

    await expect(page.getByRole('button', { name: '적용' })).toBeDisabled();

    const firstLabel = page.locator('label:has-text("영대문자 (A-Z)")').first();
    await firstLabel.click();

    await page.getByRole('button', { name: '새로 생성' }).click();

    await expect(page.locator('text=생성된 비밀번호').first()).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('button', { name: '적용' })).toBeEnabled();

    await page.getByRole('button', { name: '취소', exact: true }).click();
  });

  test('사용할 특수문자 편집 → 다시 열어도 유지 → 기본값 복원', async ({ page }) => {
    await homePage.createFile('test-pwd-gen-symbols', true, TEST_PIN);
    await page.waitForLoadState('networkidle');

    await accountListPage.addAccount();
    await page.getByRole('button', { name: '로그인' }).click();
    await page.waitForURL('**/accounts/new**', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });

    const generateButton = page.getByRole('button', { name: '생성' }).first();
    await generateButton.click();
    const dialog = page.getByRole('dialog').filter({ hasText: '비밀번호 생성기' });
    await expect(dialog).toBeVisible({ timeout: 5000 });

    const symbolsInput = page.getByLabel('사용할 특수문자');
    await expect(symbolsInput).toHaveValue('!@#$%^&*-_');
    const passwordInput = page.locator('input[readOnly][type="text"]');
    await expect(passwordInput).toHaveValue(/^[A-Za-z0-9!@#$%^&*\-_]{16}$/);

    await symbolsInput.fill('');
    await expect(page.locator('text=사용할 특수문자를 한 개 이상 입력해 주십시오.')).toBeVisible();
    await expect(page.getByRole('button', { name: '적용' })).toBeDisabled();

    await symbolsInput.fill('a1 !');
    await expect(symbolsInput).toHaveValue('!');
    await expect(passwordInput).toHaveValue(/^(?=.*!)[A-Za-z0-9!]{16}$/);

    await page.getByRole('button', { name: '취소', exact: true }).click();
    await expect(dialog).not.toBeVisible({ timeout: 5000 });

    await generateButton.click();
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(symbolsInput).toHaveValue('!');

    await page.getByRole('button', { name: '기본값' }).click();
    await expect(symbolsInput).toHaveValue('!@#$%^&*-_');
    expect(await page.evaluate(() => localStorage.getItem('kiyo_password_symbols'))).toBeNull();

    await page.getByRole('button', { name: '취소', exact: true }).click();
  });

  test('길이 최솟값/최댓값 확인 (8자/32자)', async ({ page }) => {
    await homePage.createFile('test-pwd-gen-length', true, TEST_PIN);
    await page.waitForLoadState('networkidle');

    await accountListPage.addAccount();
    await page.getByRole('button', { name: '로그인' }).click();
    await page.waitForURL('**/accounts/new**', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });

    const generateButton = page.getByRole('button', { name: '생성' }).first();
    await generateButton.click();
    await expect(page.getByRole('dialog').filter({ hasText: '비밀번호 생성기' })).toBeVisible({ timeout: 5000 });

    const lengthSlider = page.locator('input[type="range"]');
    await expect(lengthSlider).toBeVisible();

    await lengthSlider.fill('8');
    await expect(page.locator('text=길이: 8자')).toBeVisible();
    await page.getByRole('button', { name: '새로 생성' }).click();
    await expect(page.locator('input[readOnly][type="text"]')).toHaveValue(/^.{8}$/);

    await lengthSlider.fill('32');
    await expect(page.locator('text=길이: 32자')).toBeVisible();
    await page.getByRole('button', { name: '새로 생성' }).click();
    await expect(page.locator('input[readOnly][type="text"]')).toHaveValue(/^.{32}$/);

    await page.getByRole('button', { name: '취소', exact: true }).click();
  });
});