import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage, AccountListPage } from '../../pages/HomePage';
import { TemplateListPage, TemplateEditPage } from '../../pages/TemplatePages';

test.describe('템플릿 CRUD (Template CRUD)', () => {
  let homePage: HomePage;
  let accountListPage: AccountListPage;
  let templateListPage: TemplateListPage;
  let templateEditPage: TemplateEditPage;

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());

    homePage = new HomePage(page);
    accountListPage = new AccountListPage(page);
    templateListPage = new TemplateListPage(page);
    templateEditPage = new TemplateEditPage(page);

    await homePage.createFile('test-template-crud', true, TEST_PIN);
  });

  test.describe('템플릿 생성 (Create Template)', () => {
    test('템플릿 리스트 페이지 이동 → 템플릿 생성 → 저장 → 리스트에 표시', async () => {
      await accountListPage.clickSettings();
      await templateListPage.goto();

      await templateListPage.expectTemplateCount(5);

      await templateListPage.createTemplate();

      await templateEditPage.setName('신용카드');
      await templateEditPage.setDescription('카드번호, 만료일, CVC, 카드사');

      await templateEditPage.addField({
        type: 'text',
        label: '카드번호',
      });

      await templateEditPage.addField({
        type: 'text',
        label: '만료일',
      });

      await templateEditPage.addField({
        type: 'password',
        label: 'CVC',
      });

      await templateEditPage.addField({
        type: 'select',
        label: '카드사',
        options: ['Visa', 'Mastercard', 'Amex', 'JCB', '기타'],
      });

      await templateEditPage.save();

      await templateListPage.expectTemplateCount(6);
      const names = await templateListPage.getTemplateNames();
      expect(names).toContain('신용카드');
    });
  });

  test.describe('템플릿 조회 (Read Template)', () => {
    test.beforeEach(async () => {
      await accountListPage.clickSettings();
      await templateListPage.goto();
      await templateListPage.createTemplate();
      await templateEditPage.setName('서버 접속');
      await templateEditPage.setDescription('SSH 접속 정보');
      await templateEditPage.addField({ type: 'text', label: '호스트' });
      await templateEditPage.addField({ type: 'text', label: '포트' });
      await templateEditPage.addField({ type: 'text', label: '사용자명' });
      await templateEditPage.addField({ type: 'password', label: '비밀번호' });
      await templateEditPage.addField({ type: 'text', label: 'SSH 키 경로' });
      await templateEditPage.save();
    });

    test('템플릿 클릭 → 수정 페이지에서 모든 필드 정의 확인', async () => {
      await templateListPage.clickTemplate('서버 접속');

      await templateEditPage.expectFieldCount(5);
      await templateEditPage.expectFieldAt(0, { label: '호스트', type: 'text' });
      await templateEditPage.expectFieldAt(1, { label: '포트', type: 'text' });
      await templateEditPage.expectFieldAt(2, { label: '사용자명', type: 'text' });
      await templateEditPage.expectFieldAt(3, { label: '비밀번호', type: 'password' });
      await templateEditPage.expectFieldAt(4, { label: 'SSH 키 경로', type: 'text' });

      await expect(templateEditPage.nameInput).toHaveValue('서버 접속');
      await expect(templateEditPage.descriptionInput).toHaveValue('SSH 접속 정보');

      await templateEditPage.cancel();
      await templateListPage.expectTemplateCount(6);
    });
  });

  test.describe('템플릿 수정 (Update Template)', () => {
    test.beforeEach(async () => {
      await accountListPage.clickSettings();
      await templateListPage.goto();
      await templateListPage.createTemplate();
      await templateEditPage.setName('기존 템플릿');
      await templateEditPage.addField({ type: 'text', label: '필드1' });
      await templateEditPage.addField({ type: 'text', label: '필드2' });
      await templateEditPage.save();
    });

    test('템플릿 편집 모드 진입 → 필드 추가/삭제/수정 → 저장 → 변경사항 반영 확인', async () => {
      await templateListPage.clickTemplate('기존 템플릿');

      await templateEditPage.addField({ type: 'email', label: '이메일' });
      await templateEditPage.expectFieldCount(3);

      await templateEditPage.updateField(0, { label: '수정된 필드1' });

      await templateEditPage.deleteField(1);
      await templateEditPage.expectFieldCount(2);

      await templateEditPage.save();

      await templateListPage.clickTemplate('기존 템플릿');
      await templateEditPage.expectFieldCount(2);
      await templateEditPage.expectFieldAt(0, { label: '수정된 필드1', type: 'text' });
      await templateEditPage.expectFieldAt(1, { label: '이메일', type: 'email' });
    });
  });

  test.describe('템플릿 삭제 (Delete Template)', () => {
    test.beforeEach(async () => {
      await accountListPage.clickSettings();
      await templateListPage.goto();
      await templateListPage.createTemplate();
      await templateEditPage.setName('삭제할 템플릿');
      await templateEditPage.addField({ type: 'text', label: '필드' });
      await templateEditPage.save();
    });

    test('템플릿 리스트에서 수정 진입 → 삭제 버튼 → 확인 모달에서 삭제 → 리스트에서 사라짐', async () => {
      await templateListPage.clickTemplate('삭제할 템플릿');
      await templateEditPage.delete();

      await templateListPage.expectTemplateCount(5);
    });
  });
});