import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HOME_URL } from '../../utils/account-helpers';

test.describe('볼트 생성 (Vault Creation) — Plan-7a 페이지 기반', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
  });

  test('암호화 볼트 생성 2단계 흐름', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    await page.waitForURL('**/create-vault', { timeout: 10000 });

    await expect(page.getByTestId('create-vault-stepper')).toBeVisible();
    const stepper = page.getByTestId('create-vault-stepper');
    await expect(stepper.getByText('이름')).toBeVisible();
    await expect(stepper.getByText('PIN')).toBeVisible();

    const nameInput = page.getByTestId('create-vault-name-input');
    await expect(nameInput).toBeVisible();
    await nameInput.fill('test-vault');

    await page.getByTestId('create-vault-next').click();

    const pinInput = page.getByTestId('create-vault-pin-input');
    await expect(pinInput).toBeVisible();
    await pinInput.fill(TEST_PIN);

    await expect(page.getByTestId('create-vault-target-name')).toContainText(
      'test-vault.json',
    );

    await page.getByTestId('create-vault-submit').click();

    await page.waitForURL('**/accounts', { timeout: 10000 });
    await expect(page).toHaveURL(/\/accounts$/);
  });

  test('이전 버튼 + PIN 클리어 (Q17-b)', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    await page.getByTestId('create-vault-name-input').fill('test-back');
    await page.getByTestId('create-vault-next').click();

    const pinInput = page.getByTestId('create-vault-pin-input');
    await pinInput.fill('1234');

    await page.getByTestId('create-vault-back').click();

    await expect(page.getByTestId('create-vault-name-input')).toHaveValue('test-back');

    await page.getByTestId('create-vault-next').click();

    await expect(page.getByTestId('create-vault-pin-input')).toHaveValue('');
  });

  test('PIN 단계에서 헤더 뒤로 가기는 파일명 유지와 PIN 초기화', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    const nameInput = page.getByTestId('create-vault-name-input');
    await nameInput.fill('header-back-test');
    await page.getByTestId('create-vault-next').click();
    await page.getByTestId('create-vault-pin-input').fill('1234');
    await page.getByRole('button', { name: /홈으로|뒤로 가기/ }).click();
    await expect(nameInput).toHaveValue('header-back-test', { timeout: 3000 });
    await page.getByTestId('create-vault-next').click();
    await expect(page.getByTestId('create-vault-pin-input')).toHaveValue('');
  });

  test('PIN 단계에서 브라우저 뒤로 가기는 파일명 유지와 PIN 초기화', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    const nameInput = page.getByTestId('create-vault-name-input');
    await nameInput.fill('browser-back-test');
    await page.getByTestId('create-vault-next').click();
    await page.getByTestId('create-vault-pin-input').fill('1234');
    await page.goBack();
    await expect(nameInput).toHaveValue('browser-back-test', { timeout: 3000 });
    await page.getByTestId('create-vault-next').click();
    await expect(page.getByTestId('create-vault-pin-input')).toHaveValue('');
    await page.goBack();
    await page.goBack();
    await expect(page.getByTestId('create-vault-link')).toBeVisible();
  });

  test('빈 파일명: 다음 버튼 enabled, 누르면 defaultValue 적용', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();

    const nextButton = page.getByTestId('create-vault-next');
    await expect(nextButton).toBeEnabled();

    await expect(page.getByTestId('create-vault-name-error')).not.toBeVisible();

    await nextButton.click();
    await expect(page).toHaveURL(/\/create-vault/);
    await expect(page.getByTestId('create-vault-target-name')).toContainText(
      'my-accounts.json',
    );
  });

  test('위험 문자: 인라인 에러 + 다음 버튼 disabled (Q11-c, Q12-a)', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    const nameInput = page.getByTestId('create-vault-name-input');
    await nameInput.fill('test/file');

    await expect(page.getByTestId('create-vault-name-error')).toBeVisible();
    await expect(page.getByTestId('create-vault-name-error')).toContainText(
      '문자를 사용할 수 없습니다',
    );

    await expect(page.getByTestId('create-vault-next')).toBeDisabled();
  });

  test('길이 초과 (51자): 인라인 에러 + 다음 버튼 disabled', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    const nameInput = page.getByTestId('create-vault-name-input');
    await nameInput.fill('a'.repeat(51));

    await expect(page.getByTestId('create-vault-name-error')).toBeVisible();
    await expect(page.getByTestId('create-vault-name-error')).toContainText(
      '50자 이하',
    );
    await expect(page.getByTestId('create-vault-next')).toBeDisabled();
  });

  test('입력 수정 시 에러 자동 클리어 (Q16-a)', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    const nameInput = page.getByTestId('create-vault-name-input');
    await nameInput.fill('test/bad');

    await expect(page.getByTestId('create-vault-name-error')).toBeVisible();

    await nameInput.fill('test-good');

    await expect(page.getByTestId('create-vault-name-error')).not.toBeVisible();
    await expect(page.getByTestId('create-vault-next')).toBeEnabled();
  });

  test('PIN 4자 미만: 생성 버튼 disabled (Q13-b, Q14-1)', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    await page.getByTestId('create-vault-name-input').fill('test-pin');
    await page.getByTestId('create-vault-next').click();

    const pinInput = page.getByTestId('create-vault-pin-input');
    await pinInput.fill('123');

    await expect(page.getByTestId('create-vault-submit')).toBeDisabled();
  });

  test('취소: 홈으로 버튼 (←) → / 이동', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    await page.waitForURL('**/create-vault');

    await page.getByRole('button', { name: '홈으로' }).click();
    await page.waitForURL(HOME_URL, { timeout: 5000 });
    await expect(page.getByTestId('create-vault-link')).toBeVisible();
  });
});
