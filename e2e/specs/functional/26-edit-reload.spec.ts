import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { seedPlainVault } from '../../fixtures/seed-plain-vault';
import { createVault } from '../../utils/vault-creation';

const account = {
  id: 1,
  templateId: 'default-template',
  title: '합성 계정',
  description: '',
  tags: ['업무'],
  favorite: false,
  createdAt: 1,
  updatedAt: 1,
  websiteUrl: 'https://example.test/login',
  fields: [
    { id: 'f1', accountId: 1, label: '이메일', type: 'email', value: 'review@example.test', order: 1 },
    { id: 'f2', accountId: 1, label: '메모', type: 'text', value: '합성 메모', order: 2 },
  ],
};

const saveButton = (page: Page) => page.getByRole('button', { name: '저장', exact: true });
const titleInput = (page: Page) => page.getByLabel('제목', { exact: true });
const templateName = (page: Page) => page.getByLabel('템플릿 이름', { exact: true });

async function openFirstTemplate(page: Page) {
  await page.getByRole('button', { name: '템플릿', exact: true }).click();
  await page.getByRole('button', { name: /로그인/ }).first().click();
  await expect(templateName(page)).toHaveValue('로그인');
}

test.describe('편집 화면을 새로고침해도 내용이 사라지지 않는다', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('create-vault-link')).toBeVisible();
  });

  test('계정 편집을 새로고침한 뒤 그대로 저장해도 원래 내용이 남는다', async ({ page }) => {
    await seedPlainVault(page, [account]);
    await page.goto('/accounts/1/edit');

    await expect(saveButton(page)).toBeVisible();
    await expect(titleInput(page)).toHaveValue('합성 계정');
    await expect(page.getByTestId('account-field-editor')).toHaveCount(2);

    await saveButton(page).click();
    await expect(page).toHaveURL(/\/accounts\/1$/);
    await page.goto('/accounts');
    await page.getByTestId('account-title').click();
    const sheet = page.getByRole('dialog', { name: '합성 계정' });
    await expect(sheet.getByText('review@example.test')).toBeVisible();
    await expect(sheet.getByText('합성 메모')).toBeVisible();
    await expect(sheet.getByText('업무')).toBeVisible();
  });

  test('템플릿 편집을 새로고침한 뒤 고친 이름이 저장된다', async ({ page }) => {
    await createVault(page, { fileName: 'reload-template', encrypted: false });
    await openFirstTemplate(page);
    await page.reload();

    await expect(templateName(page)).toHaveValue('로그인');
    await expect(page.getByTestId('template-field-editor')).toHaveCount(3);
    await templateName(page).fill('고친 이름');
    await saveButton(page).click();
    await expect(page).toHaveURL(/\/templates$/);
    await page.reload();
    await expect(page.getByText('고친 이름')).toBeVisible();
  });

  test('PIN 있는 볼트의 템플릿 편집을 새로고침하면 잠금 화면으로 간다', async ({ page }) => {
    await createVault(page, { fileName: 'reload-locked' });
    await openFirstTemplate(page);
    await page.reload();

    await expect(page).toHaveURL(/\/auth$/);
  });

  test('템플릿을 고른 새 계정 화면을 새로고침해도 항목이 남는다', async ({ page }) => {
    await seedPlainVault(page, [account]);
    await page.getByRole('button', { name: '계정 추가' }).first().click();
    await page.getByRole('button', { name: /로그인/ }).first().click();
    await expect(page.getByTestId('account-field-editor')).toHaveCount(3);
    await page.reload();

    await expect(page.getByTestId('account-field-editor')).toHaveCount(3);
  });

  test('없는 계정과 템플릿의 편집 주소는 안내만 보이고 저장할 수 없다', async ({ page }) => {
    await seedPlainVault(page, [account]);

    await page.goto('/accounts/999/edit');
    await expect(page.getByText('계정 정보를 찾을 수 없습니다.')).toBeVisible();
    await expect(saveButton(page)).toHaveCount(0);

    await page.goto('/templates/missing/edit');
    await expect(page.getByText('템플릿을 찾을 수 없습니다.')).toBeVisible();
    await expect(saveButton(page)).toHaveCount(0);
  });

  test('볼트 파일을 읽지 못하면 오류를 안내하고 편집 폼을 띄우지 않는다', async ({ page }) => {
    await seedPlainVault(page, [account]);
    await page.evaluate(() => {
      const session = JSON.parse(localStorage.getItem('kiyo-session')!);
      session.state.activeFileName = 'missing.json';
      localStorage.setItem('kiyo-session', JSON.stringify(session));
    });
    await page.goto('/accounts/1/edit');

    await expect(page.getByRole('alert')).toContainText('데이터를 불러올 수 없습니다');
    await expect(saveButton(page)).toHaveCount(0);
  });
});
