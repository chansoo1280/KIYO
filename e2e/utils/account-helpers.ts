import { type Page, expect } from '@playwright/test';

export const ACCOUNT_DETAIL_URL = /\/accounts\/\d+$/;

export const ACCOUNT_LIST_URL = /\/accounts$/;

export const HOME_URL = (url: URL) => url.pathname === '/' || url.pathname === '/home';

export async function fillDynamicField(page: Page, labelText: string, value: string): Promise<void> {
  const fieldContainer = page.getByTestId('account-field-editor').filter({ has: page.getByText(labelText, { exact: true }) });
  const valueInput = fieldContainer.locator('[data-field-value="true"]');
  await valueInput.waitFor({ state: 'visible', timeout: 5000 });
  await valueInput.fill(value);
}

export async function fillFixedField(page: Page, label: string, value: string): Promise<void> {
  if (label.includes("자동완성용")) {
    const disclosure = page.getByRole('button', { name: /자동완성 설정/ });
    if (await disclosure.getAttribute('aria-expanded') === 'false') await disclosure.click();
  }
  const input = page.getByLabel(label);
  await input.waitFor({ state: 'visible', timeout: 5000 });
  await input.fill(value);
}

export interface NewAccount {
  title: string;
  url: string;
  username: string;
  password: string;
  note: string;
}

export async function createAccount(
  page: Page,
  account: NewAccount,
  templateName = '로그인',
): Promise<void> {
  await page.getByRole('button', { name: /Add account|계정 추가/ }).first().click();
  await page.getByRole('dialog').filter({ hasText: '템플릿 선택' }).getByRole('button', { name: templateName }).click();
  await page.waitForURL('**/accounts/new**', { timeout: 10000 });
  await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });

  await fillFixedField(page, '제목', account.title);
  await fillFixedField(page, '웹사이트 URL (자동완성용)', account.url);
  await fillDynamicField(page, '아이디/이메일', account.username);
  await fillDynamicField(page, '비밀번호', account.password);
  await fillDynamicField(page, '메모', account.note);

  await page.getByRole('button', { name: '저장' }).click();
  await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });
  await expect(page.getByRole('button', { name: '수정', exact: true })).toBeVisible();

  await page.getByRole('dialog', { name: account.title }).getByRole('button', { name: '닫기' }).click();
  await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });
  await expect(page.locator('article[role="button"]').filter({ hasText: account.title })).toBeVisible();
}
