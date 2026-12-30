import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage, AccountListPage } from '../../pages/HomePage';
import { ACCOUNT_LIST_URL, fillDynamicField, fillFixedField } from '../../utils/account-helpers';

// 참고: docs/specs/vault-persistence.md FR-6, ux.md 4장 "저장 실패"
// 기기 저장 공간을 실제로 채우는 대신, 볼트 레코드(files 저장소) 쓰기에서
// 브라우저가 내는 QuotaExceededError를 그대로 던지게 한다.
async function installQuotaSwitch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __kiyoStorageFull?: boolean; __kiyoQuotaHits?: number };
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      if (w.__kiyoStorageFull && this.name === 'files') {
        w.__kiyoQuotaHits = (w.__kiyoQuotaHits ?? 0) + 1;
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      return originalPut.apply(this, args);
    };
  });
}

const setStorageFull = (page: Page, full: boolean) =>
  page.evaluate((value) => {
    (window as unknown as { __kiyoStorageFull?: boolean }).__kiyoStorageFull = value;
  }, full);

const quotaHits = (page: Page) =>
  page.evaluate(() => (window as unknown as { __kiyoQuotaHits?: number }).__kiyoQuotaHits ?? 0);

// page.goto는 새로고침이라 볼트가 잠긴다. 저장 안 된 변경을 지키려면 앱 안에서 이동한다.
const navigateInApp = (page: Page, path: string) =>
  page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);

async function submitNewAccount(page: Page, title: string) {
  await page.getByRole('button', { name: /Add account|계정 추가/ }).first().click();
  await page.getByRole('dialog').filter({ hasText: '템플릿 선택' }).getByRole('button', { name: '로그인' }).click();
  await page.waitForURL('**/accounts/new**', { timeout: 10000 });
  await page.waitForSelector('[data-testid="account-field-editor"]', { timeout: 15000 });
  await fillFixedField(page, '제목', title);
  await fillDynamicField(page, '아이디/이메일', 'user@example.com');
  await fillDynamicField(page, '비밀번호', 'pw-1234');
  await page.getByRole('button', { name: '저장' }).click();
}

async function unlock(page: Page) {
  await page.waitForURL('**/auth', { timeout: 10000 });
  await page.fill('input[type="password"]', TEST_PIN);
  await page.getByRole('button', { name: '확인' }).click();
  await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });
}

const saveBanner = (page: Page) => page.getByTestId('save-failure-banner');

test.describe('저장 공간 부족 (Storage full)', () => {
  let homePage: HomePage;
  let accountListPage: AccountListPage;

  test.beforeEach(async ({ page }) => {
    await installQuotaSwitch(page);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    homePage = new HomePage(page);
    accountListPage = new AccountListPage(page);
  });

  test('저장이 실패하면 공간 부족 배너가 뜨고, 공간이 생긴 뒤 다시 저장하면 변경이 남는다', async ({ page }) => {
    await homePage.createFile('test-storage-full', true, TEST_PIN);
    await setStorageFull(page, true);

    await submitNewAccount(page, '공간부족 계정');

    await expect(saveBanner(page)).toBeVisible({ timeout: 5000 });
    await expect(saveBanner(page)).toContainText('저장 공간이 부족합니다.');
    await expect(page.getByText(/자동 백업 실패/)).toHaveCount(0);

    const hitsBefore = await quotaHits(page);
    await saveBanner(page).getByRole('button', { name: '다시 저장' }).click();
    await expect.poll(() => quotaHits(page)).toBeGreaterThan(hitsBefore);
    await expect(saveBanner(page).getByRole('button', { name: '다시 저장' })).toBeEnabled();
    await expect(saveBanner(page)).toContainText('저장 공간이 부족합니다.');

    await setStorageFull(page, false);
    await saveBanner(page).getByRole('button', { name: '다시 저장' }).click();
    await expect(saveBanner(page)).toHaveCount(0, { timeout: 5000 });

    await page.reload();
    await unlock(page);
    await expect(page.locator('article[role="button"]').filter({ hasText: '공간부족 계정' })).toBeVisible();
  });

  test('저장 안 된 변경이 있으면 다른 파일로 이동 전에 다시 저장할지 묻는다', async ({ page }) => {
    await homePage.createFile('test-storage-full-move', true, TEST_PIN);
    await setStorageFull(page, true);
    await submitNewAccount(page, '이동 전 계정');
    await expect(saveBanner(page)).toBeVisible({ timeout: 5000 });

    await navigateInApp(page, '/settings/file');
    await expect(page.getByRole('heading', { name: '파일 관리' })).toBeVisible();
    await page.getByRole('button', { name: '이동', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('저장되지 않은 변경이 사라집니다')).toBeVisible();

    await setStorageFull(page, false);
    await dialog.getByRole('button', { name: '다시 저장' }).click();
    await expect(page.getByRole('dialog').getByText('다른 파일로 이동')).toBeVisible({ timeout: 5000 });
    await expect(saveBanner(page)).toHaveCount(0);
  });

  test.describe('자동 잠금', () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install();
      await page.goto('/');
      await page.waitForLoadState('networkidle');
    });

    test('잠그기 직전 저장도 실패하면 잠그고, 다음 잠금 해제 때 변경이 사라졌다고 한 번 알린다', async ({ page }) => {
      await homePage.createFile('test-storage-full-autolock', true, TEST_PIN);
      await accountListPage.openSettingsSection('잠금·인증');
      await page.locator('select[aria-label="자동잠금 시간 선택"]').selectOption('1m');
      await expect(page.getByText('자동잠금: 1분로 설정되었습니다.')).toBeVisible({ timeout: 5000 });

      await setStorageFull(page, true);
      await navigateInApp(page, '/accounts');
      await page.waitForURL(ACCOUNT_LIST_URL);
      await submitNewAccount(page, '사라질 계정');
      await expect(saveBanner(page)).toBeVisible({ timeout: 5000 });

      await page.clock.runFor(65_000);
      await page.waitForURL('**/auth', { timeout: 5000 });
      await setStorageFull(page, false);

      await page.fill('input[type="password"]', TEST_PIN);
      await page.getByRole('button', { name: '확인' }).click();
      await page.waitForURL(ACCOUNT_LIST_URL, { timeout: 10000 });

      const notice = page.getByTestId('save-lost-notice');
      await expect(notice).toContainText('저장하지 못한 변경이 있어 사라졌습니다.');
      await expect(page.locator('article[role="button"]').filter({ hasText: '사라질 계정' })).toHaveCount(0);
      await notice.getByRole('button', { name: '확인' }).click();
      await expect(notice).toHaveCount(0);
    });
  });
});
