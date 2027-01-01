import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { seedPlainVault } from '../../fixtures/seed-plain-vault';

const account = (id: number) => ({
  id,
  templateId: 'default-template',
  title: `합성 계정 ${id}`,
  description: '',
  tags: id === 1 ? ['업무'] : [],
  favorite: false,
  createdAt: 1,
  updatedAt: 1,
  fields: [{ id: `f${id}`, accountId: id, label: '이메일', type: 'email', value: `user${id}@example.test`, order: 1 }],
});

const seed = async (page: Page, count: number) => {
  await page.goto('/');
  await expect(page.getByTestId('create-vault-link')).toBeVisible();
  await seedPlainVault(page, Array.from({ length: count }, (_, index) => account(index + 1)));
};

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const sheet = (page: Page, title: string) => page.getByRole('dialog', { name: title, exact: true });
const row = (page: Page, id: number) => page.locator(`article[data-account-row-id="${id}"]`);
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

const createAccount = async (page: Page, title: string) => {
  await page.getByRole('button', { name: /^(계정 추가|Add account)$/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /직접 입력/ }).click();
  await page.getByLabel('제목', { exact: true }).fill(title);
  await button(page, '저장').click();
  await expect(sheet(page, title)).toBeVisible();
};

const editTitle = async (page: Page, title: string) => {
  await button(page, '수정').click();
  await page.getByLabel('제목', { exact: true }).fill(title);
  await button(page, '저장').click();
  await expect(sheet(page, title)).toBeVisible();
};

test.use({ viewport: { width: 384, height: 796 } });

test.describe('저장한 뒤 목록 위에 그 계정의 상세 시트가 열린다', () => {
  for (const count of [40, 150]) {
    test(`계정 ${count}개에서 새로 만들면 목록이 새 계정으로 스크롤되고, 닫아도 그 자리에 있다`, async ({ page }) => {
      await seed(page, count);
      await createAccount(page, '새로 만든 계정');

      await expect(page.getByTestId('accounts-header-title')).toHaveCount(1);
      await expect(row(page, count + 1)).toBeInViewport({ ratio: 1 });

      await button(page, '닫기').click();
      await expect(page).toHaveURL(/\/accounts$/);
      await expect(sheet(page, '새로 만든 계정')).toBeHidden();
      await expect(row(page, count + 1)).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
      await expect(row(page, count + 1)).toBeInViewport({ ratio: 1 });
    });

    test(`계정 ${count}개에서 중간 계정을 고치면 그 계정이 시트 위로 보인다`, async ({ page }) => {
      const id = Math.floor(count / 2);
      await seed(page, count);
      await button(page, 'Search').click();
      await page.getByPlaceholder(/제목이나 이메일로 검색/).fill(`user${id}@`);
      await row(page, id).click();
      await editTitle(page, '고친 계정');

      const rowBox = async () => (await row(page, id).boundingBox())!;
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
      const panelTop = (await sheet(page, '고친 계정').locator('header').boundingBox())!.y;
      await expect.poll(async () => (await rowBox()).y).toBeGreaterThanOrEqual(0);
      await expect.poll(async () => (await rowBox()).y + (await rowBox()).height).toBeLessThan(panelTop);

      await page.goBack();
      await expect(page).toHaveURL(/\/accounts$/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(row(page, id)).toBeInViewport({ ratio: 1 });
    });
  }

  test('고친 뒤 뒤로 가면 편집 화면이 아니라 목록이 나온다', async ({ page }) => {
    await seed(page, 3);
    await row(page, 2).click();
    await editTitle(page, '첫 번째 수정');
    await editTitle(page, '두 번째 수정');

    await page.goBack();

    await expect(page).toHaveURL(/\/accounts$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(row(page, 2)).toContainText('두 번째 수정');
  });

  test('편집을 취소하면 보던 상세 시트로 돌아온다', async ({ page }) => {
    await seed(page, 3);
    await row(page, 2).click();
    await button(page, '수정').click();
    await button(page, '뒤로 가기').click();

    await expect(sheet(page, '합성 계정 2')).toBeVisible();
    await button(page, '닫기').click();
    await expect(page).toHaveURL(/\/accounts$/);
  });

  test('편집 화면을 새로고침한 뒤 저장해도 시트가 열리고 닫으면 목록이 나온다', async ({ page }) => {
    await seed(page, 3);
    await row(page, 2).click();
    await button(page, '수정').click();
    await page.reload();
    await page.getByLabel('제목', { exact: true }).fill('새로고침 뒤 수정');
    await button(page, '저장').click();
    await expect(sheet(page, '새로고침 뒤 수정')).toBeVisible();

    await button(page, '닫기').click();
    await expect(page).toHaveURL(/\/accounts$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('목록에서 눌러 연 시트는 보던 스크롤 위치를 바꾸지 않는다', async ({ page }) => {
    await seed(page, 40);
    await row(page, 20).scrollIntoViewIfNeeded();
    const before = await scrollY(page);
    expect(before).toBeGreaterThan(0);
    await row(page, 20).click();
    await expect(sheet(page, '합성 계정 20')).toBeVisible();
    expect(await scrollY(page)).toBe(before);

    await button(page, '닫기').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(() => scrollY(page)).toBe(before);
  });

  test('상세 주소로 바로 들어오면 전체 화면 상세 대신 목록이 나온다', async ({ page }) => {
    await seed(page, 3);
    await page.goto('/accounts/2');

    await expect(page).toHaveURL(/\/accounts$/);
    await expect(row(page, 2)).toBeVisible();
  });
});
