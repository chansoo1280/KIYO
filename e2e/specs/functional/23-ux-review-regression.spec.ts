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

test.describe('2026-12-23 사용성 리뷰 회귀 재현', () => {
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

  test('UX-01: 프리셋 선택 후 직접 수정한 URL의 도메인이 저장된 자동완성 대상에 반영된다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-url' });
    await editSavedLogin(page);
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

  test('UX-02: 템플릿 항목 이름에 여러 문자를 연속 입력해도 값과 포커스가 유지된다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-template-type' });
    await button(page, 'Templates').click();
    await button(page, '템플릿 추가').click();
    await page.getByLabel('템플릿 이름', { exact: true }).fill('합성 템플릿');
    await button(page, '필드 추가').click();
    const name = page.getByPlaceholder('항목 이름').first();
    await name.focus();
    await page.keyboard.type('ABCDE', { delay: 70 });
    await expect.soft(name).toHaveValue('ABCDE');
    await expect.soft(name).toBeFocused();
  });

  test('UX-03: 이름이 비고 값이 있는 행을 저장해도 입력 내용을 조용히 누락하지 않는다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-empty-label' });
    await editSavedLogin(page);
    const row = fieldRow(page, 0);
    const name = row.getByPlaceholder('항목 이름');
    const value = row.locator('input[type="email"]');
    const marker = 'review-preserve@example.test';
    await expect(name).toHaveValue('아이디/이메일');
    await expect(value).toHaveValue(username);
    await name.fill('');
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

  test('UX-04a: 320px 상세에서 긴 계정 제목 전체를 실제 화면에서 읽을 수 있다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-title-width' });
    await openSavedLogin(page);
    await page.setViewportSize({ width: 320, height: 640 });
    const matches = page.getByText(accountTitle, { exact: true });
    await expect(matches.first()).toBeVisible();
    const measured = await matches.evaluateAll((els) =>
      els.map((node) => {
        const el = node as HTMLElement;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          clientWidth: el.clientWidth,
          scrollWidth: el.scrollWidth,
          clientHeight: el.clientHeight,
          scrollHeight: el.scrollHeight,
          fits:
            style.visibility === 'visible' &&
            style.display !== 'none' &&
            rect.width > 20 &&
            rect.height > 10 &&
            rect.left >= -1 &&
            rect.right <= innerWidth + 1 &&
            el.scrollWidth <= el.clientWidth + 1 &&
            el.scrollHeight <= el.clientHeight + 1,
        };
      }),
    );
    expect(measured.some((item) => item.fits), JSON.stringify(measured)).toBe(true);
  });

  test('UX-04b: 320px 로그인 편집에서 일반적인 항목명 전체를 읽을 폭이 있다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-label-width' });
    await editSavedLogin(page);
    await page.setViewportSize({ width: 320, height: 640 });
    const name = fieldRow(page, 0).getByPlaceholder('항목 이름');
    await expect(name).toBeVisible();
    await expect(name).toHaveValue('아이디/이메일');
    const measured = await name.evaluate((el) => {
      const input = el as HTMLInputElement;
      const style = getComputedStyle(input);
      const ctx = document.createElement('canvas').getContext('2d');
      if (ctx === null) throw new Error('2D text measurement is unavailable');
      ctx.font = style.font;
      const letterSpacing = Number.parseFloat(style.letterSpacing) || 0;
      const required = ctx.measureText(input.value).width + letterSpacing * (input.value.length - 1);
      const available = input.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
      return { available, required, text: input.value };
    });
    expect(measured.available + 1, JSON.stringify(measured)).toBeGreaterThanOrEqual(measured.required);
  });

  test('UX-05: 호환되는 이메일과 텍스트 종류를 전환하고 되돌려도 입력값이 보존된다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-compatible-type' });
    await editSavedLogin(page);
    const row = fieldRow(page, 0);
    const kind = row.locator('select');
    await expect(kind).toHaveValue('email');
    await expect(row.locator('input[type="email"]')).toHaveValue(username);
    await kind.selectOption('text');
    const textValue = row.locator('input[type="text"]').last();
    await expect(textValue).toBeVisible();
    const converted = await textValue.inputValue();
    await kind.selectOption('email');
    const emailValue = row.locator('input[type="email"]');
    await expect(emailValue).toBeVisible();
    const reverted = await emailValue.inputValue();
    expect({ converted, reverted }).toEqual({ converted: username, reverted: username });
  });

  test('UX-06: PIN 없이 만들기의 평문 저장 의미를 선택 전 확인할 수 있으며 평문 생성은 가능하다', async ({ page }) => {
    await page.getByTestId('create-vault-link').click();
    await page.getByTestId('create-vault-name-input').fill('ux-plain-vault');
    await page.getByTestId('create-vault-next').click();
    const skip = page.getByTestId('create-vault-skip-pin');
    await expect(skip).toBeVisible();
    const pinStep = page.locator('section').filter({ has: skip });
    await expect.soft(pinStep).toContainText(
      /암호화되지|암호화하지|암호화하지 않|암호화 없이|암호화를 하지|평문/,
    );
    await skip.click();
    await expect(page).toHaveURL('/accounts');
    await expect(button(page, '계정 추가')).toBeVisible();
  });

  test('UX-07a: 템플릿 선택 모달을 여는 순간과 Tab 이동 중 포커스가 모달 안에 머문다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-modal-focus' });
    await button(page, '계정 추가').click();
    const dialog = page.getByRole('dialog', { name: '템플릿 선택' });
    await expect(dialog).toBeVisible();
    const focusInside = () =>
      dialog.evaluate((el) => el.contains(document.activeElement));
    await expect.soft.poll(focusInside, { message: '열린 모달에 초기 포커스 전달' }).toBe(true);
    let escaped = 0;
    for (let i = 0; i < 10; i += 1) {
      await page.keyboard.press('Tab');
      if (!(await focusInside())) escaped += 1;
    }
    expect.soft(escaped, '모달이 열린 상태에서 Tab이 모달 밖에 포커스하면 안 됨').toBe(0);
    await page.keyboard.press('Escape');
    await expect.soft(dialog).toHaveCount(0);
  });

  test('UX-07b: 로그인 편집의 동적 이름·종류·내용 입력에 구체적인 접근 이름이 연결된다', async ({ page }) => {
    await createVault(page, { fileName: 'ux-dynamic-labels' });
    await editSavedLogin(page);
    const rows = page.getByTestId('account-field-editor');
    await expect(rows).toHaveCount(3);
    const controls = await rows.locator('input:not([type="hidden"]),select,textarea').evaluateAll(
      (elements) =>
        elements.map((el) => {
          const control = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
          const namedBy = (control.getAttribute('aria-labelledby') ?? '').split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
            .filter(Boolean);
          const labels = Array.from(control.labels ?? [], (label) => label.textContent?.trim() ?? '')
            .filter(Boolean);
          const name = [control.getAttribute('aria-label')?.trim(), ...namedBy, ...labels]
            .filter(Boolean).join(' ');
          return { role: control.tagName, type: control.getAttribute('type'), name };
        }),
    );
    expect(controls).toHaveLength(9);
    expect(
      controls.filter((control) => !control.name),
      '동적 필드의 이름/종류/값을 키보드·스크린 리더에서 식별할 실제 연결 레이블 필요',
    ).toEqual([]);
  });
});
