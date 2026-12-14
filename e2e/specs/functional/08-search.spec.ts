import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage, AccountListPage } from '../../pages/HomePage';
import { createAccount } from '../../utils/account-helpers';

test.describe('검색 (Search)', () => {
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

  test.describe('기본 검색 기능', () => {
    test.beforeEach(async ({ page }) => {
      await homePage.createFile('test-search', true, TEST_PIN);
      await page.waitForLoadState('networkidle');

      const accounts = [
        { title: 'GitHub Personal', url: 'https://github.com', username: 'devuser', password: 'GitHub123!', note: 'Personal GitHub' },
        { title: 'Gmail Work', url: 'https://gmail.com', username: 'work@company.com', password: 'Gmail456!', note: 'Work email' },
        { title: 'AWS Console', url: 'https://aws.amazon.com/console', username: 'awsadmin', password: 'AWS789!', note: 'AWS admin' },
        { title: 'Slack Team', url: 'https://slack.com', username: 'teamuser', password: 'Slack111!', note: 'Team chat' },
        { title: 'Notion Wiki', url: 'https://notion.so', username: 'wikiuser', password: 'Notion222!', note: 'Personal wiki' },
      ];

      for (const account of accounts) {
        await createAccount(page, account);
      }

      await accountListPage.expectAccountCount(5);
    });

    test('검색 버튼 클릭 → 검색창 표시 → 키워드 입력 → 실시간 필터링 확인 (제목 기준)', async ({ page }) => {
      const searchButton = page.getByRole('button', { name: /Search|검색/ });
      await expect(searchButton).toBeVisible();
      await searchButton.click();

      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
      await expect(searchInput).toBeVisible({ timeout: 5000 });
      await expect(searchInput).toBeFocused();

      await searchInput.fill('GitHub');

      const accountItems = page.locator('article[role="button"]');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('GitHub Personal');

      await searchInput.fill('Work');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('Gmail Work');

      await searchInput.fill('AWS');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('AWS Console');

      await searchInput.fill('github');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('GitHub Personal');

      await searchInput.fill('');
      await expect(accountItems).toHaveCount(5);
    });

    test('아이디/이메일 필드 값으로 검색 (제목에 없는 값)', async ({ page }) => {
      await page.getByRole('button', { name: /Search|검색/ }).click();
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
      await expect(searchInput).toBeVisible();
      const accountItems = page.locator('article[role="button"]');

      await searchInput.fill('company.com');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('Gmail Work');

      await searchInput.fill('wikiuser');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('Notion Wiki');

      await searchInput.fill('Gmail456!');
      await expect(accountItems).toHaveCount(0);
      await searchInput.fill('Team chat');
      await expect(accountItems).toHaveCount(0);

      await searchInput.fill('');
      await expect(accountItems).toHaveCount(5);
    });

    test('검색 결과 없음 → 빈 리스트 표시 (별도 메시지 대신 리스트 비움)', async ({ page }) => {
      await page.getByRole('button', { name: /Search|검색/ }).click();
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
      await expect(searchInput).toBeVisible();

      await searchInput.fill('존재하지않는계정');

      const accountItems = page.locator('article[role="button"]');
      await expect(accountItems).toHaveCount(0);
    });

    test('X 버튼으로 검색 초기화', async ({ page }) => {
      await page.getByRole('button', { name: /Search|검색/ }).click();
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
      await expect(searchInput).toBeVisible();

      await searchInput.fill('GitHub');

      const clearButton = page.getByRole('button', { name: 'Clear search' });
      await expect(clearButton).toBeVisible();
      await clearButton.click();

      await expect(searchInput).toHaveValue('');

      const accountItems = page.locator('article[role="button"]');
      await expect(accountItems).toHaveCount(5);
    });

    test('검색 버튼 토글로 검색창 열기/닫기', async ({ page }) => {
      const searchButton = page.getByRole('button', { name: /Search|검색/ });
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');

      await expect(searchInput).not.toBeVisible();

      await searchButton.click();
      await expect(searchInput).toBeVisible();

      await searchButton.click();
      await expect(searchInput).not.toBeVisible();

      await searchButton.click();
      await expect(searchInput).toBeVisible();
      await expect(searchInput).toHaveValue('');
    });
  });
});