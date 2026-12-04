import { type Page, type Locator, expect } from '@playwright/test';

/** 계정 상세 페이지 URL (/accounts/:id). /accounts/new 와 /accounts/:id/edit 는 매칭하지 않는다. */
export const ACCOUNT_DETAIL_URL = /\/accounts\/\d+$/;

/** 계정 리스트 페이지 URL. */
export const ACCOUNT_LIST_URL = /\/accounts$/;

/** Home(파일 선택) 화면 URL. `/`는 RootRedirect가 곧바로 `/home`으로 바꿀 수 있어 둘 다 허용. */
export const HOME_URL = (url: URL) => url.pathname === '/' || url.pathname === '/home';

/** 라벨 텍스트("항목 이름" 입력값)로 동적 필드의 값 입력란을 찾아 채운다. */
export async function fillDynamicField(page: Page, labelText: string, value: string): Promise<void> {
  const labelInputs = page.getByPlaceholder('항목 이름');
  const count = await labelInputs.count();

  let targetLabelInput: Locator | null = null;
  for (let i = 0; i < count; i++) {
    const input = labelInputs.nth(i);
    if ((await input.inputValue()) === labelText) {
      targetLabelInput = input;
      break;
    }
  }

  if (!targetLabelInput) {
    throw new Error(`Label input with text "${labelText}" not found`);
  }

  const fieldContainer = targetLabelInput.locator('xpath=ancestor::*[@data-testid="account-field-editor"][1]');

  let valueInput: Locator;
  if (labelText === '메모') {
    valueInput = fieldContainer.locator('textarea');
  } else if (labelText === '비밀번호') {
    valueInput = fieldContainer.locator('input[type="password"], input[type="text"]').first();
  } else if (labelText === '아이디/이메일') {
    valueInput = fieldContainer.locator('input[type="email"]');
  } else {
    valueInput = fieldContainer.locator('input[type="text"], input[type="url"], input[type="number"]').first();
  }

  await valueInput.waitFor({ state: 'visible', timeout: 5000 });
  await valueInput.fill(value);
}

/** 레이블로 고정 필드(제목, URL 등)를 찾아 채운다. */
export async function fillFixedField(page: Page, label: string, value: string): Promise<void> {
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

/**
 * /accounts 에서 계정을 하나 만들고 리스트로 돌아온다.
 * 저장 후 상세(/accounts/:id)로 실제 이동했는지까지 기다리므로, 저장이 실패하면 여기서 실패한다.
 */
export async function createAccount(
  page: Page,
  account: NewAccount,
  templateName: '로그인' | '기본 템플릿' = '로그인',
): Promise<void> {
  await page.getByRole('button', { name: 'Add account' }).click();
  await page.getByRole('dialog').filter({ hasText: '템플릿 선택' }).getByRole('button', { name: templateName }).click();
  await page.waitForURL('**/accounts/new**', { timeout: 10000 });
  await page.waitForSelector('input[placeholder="항목 이름"]', { timeout: 15000 });

  await fillFixedField(page, '제목', account.title);
  await fillFixedField(page, '웹사이트 URL (자동완성용)', account.url);
  await fillDynamicField(page, '아이디/이메일', account.username);
  await fillDynamicField(page, '비밀번호', account.password);
  await fillDynamicField(page, '메모', account.note);

  await page.getByRole('button', { name: '저장' }).click();
  await page.waitForURL(ACCOUNT_DETAIL_URL, { timeout: 10000 });
  // URL이 바뀐 직후엔 편집 화면의 '뒤로 가기'(navigate(-1))가 아직 남아 있을 수 있다.
  // 상세 화면의 '수정' 버튼이 보일 때까지 기다린 뒤 누른다.
  await expect(page.getByRole('button', { name: '수정' })).toBeVisible();

  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 5000 });
  await expect(page.locator('article[role="button"]').filter({ hasText: account.title })).toBeVisible();
}
