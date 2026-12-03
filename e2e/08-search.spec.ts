import { test, expect } from '@playwright/test';
import { clearIndexedDB } from './fixtures/indexeddb.fixture';
import { TEST_PIN } from './fixtures/test-data';
import { HomePage, AccountListPage } from './pages/HomePage';
import { createAccount } from './utils/account-helpers';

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
      // 1. 암호화 볼트 생성
      await homePage.createFile('test-search', true, TEST_PIN);
      await page.waitForLoadState('networkidle');

      // 2. 여러 계정 생성 (다양한 이름, URL, 사용자명)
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

      // 계정 5개 확인
      await accountListPage.expectAccountCount(5);
    });

    test('검색 버튼 클릭 → 검색창 표시 → 키워드 입력 → 실시간 필터링 확인 (제목 기준)', async ({ page }) => {
      // 1. 검색 버튼(🔍) 클릭
      const searchButton = page.getByRole('button', { name: /Search|검색/ });
      await expect(searchButton).toBeVisible();
      await searchButton.click();

      // 2. 검색 입력창 표시 확인
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
      await expect(searchInput).toBeVisible({ timeout: 5000 });
      await expect(searchInput).toBeFocused(); // autoFocus

      // 3. "GitHub" 검색 → 제목에 GitHub 포함된 계정 1개만 표시
      await searchInput.fill('GitHub');

      const accountItems = page.locator('article[role="button"]');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('GitHub Personal');

      // 4. "Work" 검색 → 제목에 Work 포함된 계정 1개만 표시 (Gmail Work)
      await searchInput.fill('Work');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('Gmail Work');

      // 5. "AWS" 검색 → 제목에 AWS 포함된 계정 1개만 표시
      await searchInput.fill('AWS');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('AWS Console');

      // 6. "github" 소문자 검색 → 대소문자 구분 없이 매칭
      await searchInput.fill('github');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('GitHub Personal');

      // 7. 빈 검색어 → 전체 표시
      await searchInput.fill('');
      await expect(accountItems).toHaveCount(5);
    });

    test('아이디/이메일 필드 값으로 검색 (제목에 없는 값)', async ({ page }) => {
      await page.getByRole('button', { name: /Search|검색/ }).click();
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
      await expect(searchInput).toBeVisible();
      const accountItems = page.locator('article[role="button"]');

      // "work@company.com"은 Gmail Work 계정의 아이디/이메일에만 있다 (제목엔 없음)
      await searchInput.fill('company.com');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('Gmail Work');

      // "wikiuser"는 Notion Wiki 계정의 아이디에만 있다
      await searchInput.fill('wikiuser');
      await expect(accountItems).toHaveCount(1);
      await expect(accountItems.first()).toContainText('Notion Wiki');

      // 비밀번호/메모 값으로는 검색되지 않는다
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

      // 존재하지 않는 키워드
      await searchInput.fill('존재하지않는계정');

      // 계정 리스트가 비어있어야 함
      const accountItems = page.locator('article[role="button"]');
      await expect(accountItems).toHaveCount(0);
    });

    test('X 버튼으로 검색 초기화', async ({ page }) => {
      await page.getByRole('button', { name: /Search|검색/ }).click();
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
      await expect(searchInput).toBeVisible();

      // 검색어 입력
      await searchInput.fill('GitHub');

      // X 버튼(✕) 표시 확인 및 클릭
      const clearButton = page.getByRole('button', { name: 'Clear search' });
      await expect(clearButton).toBeVisible();
      await clearButton.click();

      // 검색어 초기화 확인
      await expect(searchInput).toHaveValue('');

      // 전체 계정 다시 표시
      const accountItems = page.locator('article[role="button"]');
      await expect(accountItems).toHaveCount(5);
    });

    test('검색 버튼 토글로 검색창 열기/닫기', async ({ page }) => {
      const searchButton = page.getByRole('button', { name: /Search|검색/ });
      const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');

      // 초기 상태: 검색창 숨김
      await expect(searchInput).not.toBeVisible();

      // 검색 버튼 클릭 → 검색창 표시
      await searchButton.click();
      await expect(searchInput).toBeVisible();

      // 다시 검색 버튼 클릭 → 검색창 숨김 + 검색어 초기화
      await searchButton.click();
      await expect(searchInput).not.toBeVisible();

      // 검색어 초기화 확인 (닫을 때 setSearchQuery("") 호출됨)
      await searchButton.click();
      await expect(searchInput).toBeVisible();
      await expect(searchInput).toHaveValue('');
    });
  });
});