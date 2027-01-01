import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';
import {
  createAccount,
  ACCOUNT_DETAIL_URL,
} from '../../utils/account-helpers';

const accountTitle = '테스트 로그인 A - 긴 제목입니다';
const username = 'review@example.test';
const urlInputName = '웹사이트 URL (자동완성용)';
const replacementUrl = 'https://new-synthetic.example/login';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

const fieldRow = (page: Page, index: number) =>
  page.getByTestId('account-field-editor').nth(index);

async function openSavedLogin(page: Page) {
  await createAccount(page, {
    title: accountTitle,
    url: 'https://example.test/login',
    username,
    password: 'synthetic-demo-password',
    note: '합성 시험 입력',
  });
  await page.getByTestId('account-title').filter({ hasText: accountTitle }).click();
  await expect(button(page, '수정')).toBeVisible();
}

async function editSavedLogin(page: Page) {
  await openSavedLogin(page);
  await button(page, '수정').click();
  await expect(page.getByLabel('제목', { exact: true })).toHaveValue(accountTitle);
}

test.describe('입력한 내용이 그대로 저장된다', () => {
  test.use({
    viewport: { width: 360, height: 640 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    colorScheme: 'light',
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('create-vault-link')).toBeVisible();
  });

  test('프리셋 선택 후 직접 수정한 URL의 도메인이 저장된 자동완성 대상에 반영된다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-url' });
    await editSavedLogin(page);
    await page.getByRole('button', { name: /자동완성 설정/ }).click();
    const urlInput = page.getByLabel(urlInputName, { exact: true });
    await page.getByRole('button', { name: /자주 쓰는 사이트에서 선택/ }).click();
    const selector = page.getByRole('dialog');
    await selector.getByRole('button', { name: /Naver/ }).first().click();
    await selector.getByRole('button', { name: '선택 완료', exact: true }).click();
    await expect(selector).toHaveCount(0);
    await expect(urlInput).toHaveValue(/naver\.com/);
    await urlInput.fill(replacementUrl);
    await expect(urlInput).toHaveValue(replacementUrl);
    await button(page, '저장').click();
    await expect(page).toHaveURL(ACCOUNT_DETAIL_URL);
    const info = page.getByTestId('account-autofill-info');
    await expect(info).toBeVisible();
    const webTarget = info.locator('dl > div').filter({ has: page.getByText('웹사이트', { exact: true }) }).locator('dd');
    await expect(webTarget).toHaveText('new-synthetic.example');
  });

  test('저장한 계정을 다시 열어 URL을 지우면 웹사이트 대상도 사라진다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-url-clear' });
    await editSavedLogin(page);
    await page.getByRole('button', { name: /자동완성 설정/ }).click();
    await page.getByLabel(urlInputName, { exact: true }).fill('');
    await button(page, '저장').click();
    await expect(page).toHaveURL(ACCOUNT_DETAIL_URL);
    const info = page.getByTestId('account-autofill-info');
    await expect(info).toBeVisible();
    await expect(info).not.toContainText('example.test');
  });

  test('템플릿 항목 이름에 여러 문자를 연속 입력해도 값과 포커스가 유지된다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-template-type' });
    await button(page, '템플릿').click();
    await button(page, '템플릿 추가').click();
    await page.getByLabel('템플릿 이름', { exact: true }).fill('합성 템플릿');
    await button(page, '필드 추가').click();
    const name = page.getByPlaceholder('항목 이름').first();
    await name.focus();
    await page.keyboard.type('ABCDE', { delay: 70 });
    await expect.soft(name).toHaveValue('ABCDE');
    await expect.soft(name).toBeFocused();
  });

  test('이름이 비고 값이 있는 행을 저장해도 입력 내용을 조용히 누락하지 않는다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-empty-label' });
    await editSavedLogin(page);
    const row = fieldRow(page, 0);
    await row.getByRole('button', { name: /항목 수정/ }).click();
    const name = row.getByPlaceholder('항목 이름');
    const value = row.locator('input[type="email"]');
    const marker = 'review-preserve@example.test';
    await expect(name).toHaveValue('아이디/이메일');
    await expect(value).toHaveValue(username);
    await name.fill('');
    await row.getByRole('button', { name: '항목 변경 완료' }).click();
    await value.fill(marker);
    await expect(value).toHaveValue(marker);
    await button(page, '저장').click();

    await expect.poll(
      async () => {
        const saved = await button(page, '수정').isVisible();
        if (saved) {
          return await page.getByText(marker, { exact: true }).isVisible()
            ? 'saved-with-value'
            : 'saved-without-value';
        }
        const editing = await value.isVisible();
        const validation = await page.getByRole('alert').isVisible();
        const invalid = editing && (await name.getAttribute('aria-invalid')) === 'true';
        if (editing && (validation || invalid) && (await value.inputValue()) === marker) {
          return 'blocked-with-preserved-value';
        }
        return 'awaiting-save-result';
      },
      { message: '저장 결과는 값 보존 또는 이름 검증으로 입력 보존이어야 한다. 저장 후 조용히 누락하면 안 된다.' },
    ).toMatch(/^(saved-with-value|blocked-with-preserved-value)$/);
  });
});
