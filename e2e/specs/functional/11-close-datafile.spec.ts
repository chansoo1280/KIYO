import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { createVault } from '../../utils/vault-creation';
import { expectDbFilesContain, expectStoresReset } from '../../utils/db-helpers';
import { HOME_URL } from '../../utils/account-helpers';
import { confirmMoveToOtherFile, moveToOtherFile, openSettingsSection } from '../../utils/settings-helpers';

test.describe('closeDataFile (multi-vault: 이전 vault 행 보존)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
  });

  test.describe('Auth 페이지 - "첫 화면으로 돌아가기" 버튼', () => {
    test('암호화 볼트 생성 → 언락 후 → "첫 화면으로 돌아가기" 클릭 시 Home으로 이동하고 파일 선택 다이얼로그 표시', async ({ page }) => {
      await createVault(page, { fileName: 'test-back-to-home' });

      await page.reload();
      await page.waitForLoadState('networkidle');
      await page.waitForURL('**/auth', { timeout: 10000 });
      await expect(page.locator('input[type="password"]')).toBeVisible({ timeout: 10000 });
      await expect(page.getByText('PIN 번호', { exact: true })).toBeVisible();

      const backButton = page.getByRole('button', { name: '첫 화면으로 돌아가기' });
      await expect(backButton).toBeVisible({ timeout: 5000 });
      await backButton.click();
      await confirmMoveToOtherFile(page);

      await page.waitForURL(HOME_URL, { timeout: 5000 });
      await page.waitForLoadState('networkidle');

      await expect(page.getByText('파일을 선택하세요', { exact: true })).toBeVisible({ timeout: 5000 });

      await expectDbFilesContain(page, ['test-back-to-home.json']);

      await expect(page.getByTestId('file-list-item')).toHaveCount(1);
      await expect(page.getByText('test-back-to-home.json')).toBeVisible();

      await expectStoresReset(page, 'Auth - 첫 화면으로 돌아가기 후');
    });

    test('볼트 목록에서 골라 들어온 잠금 화면은 확인 없이 돌아간다', async ({ page }) => {
      await createVault(page, { fileName: 'test-list-entry' });
      await moveToOtherFile(page);
      await page.waitForURL(HOME_URL, { timeout: 5000 });

      await page.getByText('test-list-entry.json').click();
      await page.waitForURL('**/auth', { timeout: 10000 });
      await page.getByRole('button', { name: '첫 화면으로 돌아가기' }).click();

      await page.waitForURL(HOME_URL, { timeout: 5000 });
      await expect(page.getByRole('dialog').filter({ hasText: '다른 파일로 이동' })).toHaveCount(0);
      await expect(page.getByTestId('file-list-item')).toHaveCount(1);
    });
  });

  test.describe('설정 파일 페이지 - "다른 파일로 이동"', () => {
    test('암호화 볼트 생성 → 설정 파일 페이지에서 "이동" 확인 시 Home으로 이동하고 파일 선택 화면 표시', async ({ page }) => {
      await createVault(page, { fileName: 'test-settings-file-change' });

      await moveToOtherFile(page);

      await page.waitForLoadState('networkidle');
      await expect(page.getByText('파일을 선택하세요', { exact: true })).toBeVisible({ timeout: 5000 });

      await expectDbFilesContain(page, ['test-settings-file-change.json']);
      await expect(page.getByTestId('file-list-item')).toHaveCount(1);
      await expect(page.getByText('test-settings-file-change.json')).toBeVisible();

      await expectStoresReset(page, 'Settings - 파일변경 후 (암호화 볼트)');
    });

    test('비암호화 볼트에서도 "다른 파일로 이동" 동작 확인', async ({ page }) => {
      await createVault(page, {
        fileName: 'test-unencrypted-file-change',
        encrypted: false,
      });

      await moveToOtherFile(page);

      await page.waitForURL(HOME_URL, { timeout: 5000 });
      await page.waitForLoadState('networkidle');

      await expect(page.getByText('파일을 선택하세요', { exact: true })).toBeVisible({ timeout: 5000 });

      await expectDbFilesContain(page, ['test-unencrypted-file-change.json']);
      await expect(page.getByTestId('file-list-item')).toHaveCount(1);

      await expectStoresReset(page, 'Settings - 파일변경 후 (비암호화 볼트)');
    });

    test('"취소" 클릭 시 대화상자만 닫히고 설정 화면에 남는다', async ({ page }) => {
      await createVault(page, { fileName: 'test-move-cancel' });

      await openSettingsSection(page, '파일 관리');
      await page.getByRole('button', { name: '이동', exact: true }).click();
      const dialog = page.getByRole('dialog').filter({ hasText: '다른 파일로 이동' });
      await expect(dialog).toBeVisible({ timeout: 5000 });
      await dialog.getByRole('button', { name: '취소' }).click();

      await expect(dialog).not.toBeVisible();
      await expect(page).toHaveURL(/\/settings\/file$/);
      await expect(page.getByText('다른 파일로 이동')).toBeVisible();
      await expectDbFilesContain(page, ['test-move-cancel.json']);
    });
  });

  test.describe('closeDataFile 호출 후 multi-vault lifecycle', () => {
    test('Auth에서 "첫 화면으로 돌아가기" 후 다시 볼트 생성 시 정상 동작 + 이전 vault 보존', async ({ page }) => {
      await createVault(page, { fileName: 'vault-one' });

      await page.reload();
      await page.waitForLoadState('networkidle');
      await page.waitForURL('**/auth', { timeout: 10000 });

      await page.getByRole('button', { name: '첫 화면으로 돌아가기' }).click();
      await confirmMoveToOtherFile(page);
      await page.waitForURL(HOME_URL, { timeout: 5000 });
      await expect(page.getByText('파일을 선택하세요')).toBeVisible({ timeout: 5000 });

      await expectDbFilesContain(page, ['vault-one.json']);
      await expect(page.getByTestId('file-list-item')).toHaveCount(1);

      await expectStoresReset(page, 'Auth - 첫 화면으로 돌아가기 후 (두 번째 볼트 생성 전)');

      await createVault(page, { fileName: 'vault-two' });

      await expect(page.locator('main.min-h-svh')).toBeVisible({ timeout: 5000 });

      await expectDbFilesContain(page, ['vault-one.json', 'vault-two.json']);
    });

    test('설정에서 "다른 파일로 이동" 후 다시 볼트 생성 시 정상 동작 + 이전 vault 보존', async ({ page }) => {
      await createVault(page, { fileName: 'vault-settings-one' });

      await moveToOtherFile(page);

      await page.waitForLoadState('networkidle');
      await expect(page.getByText('파일을 선택하세요')).toBeVisible({ timeout: 5000 });

      await expectDbFilesContain(page, ['vault-settings-one.json']);
      await expect(page.getByTestId('file-list-item')).toHaveCount(1);

      await expectStoresReset(page, 'Settings - 파일변경 후 (두 번째 볼트 생성 전)');

      await createVault(page, { fileName: 'vault-settings-two' });

      await expect(page.locator('main.min-h-svh')).toBeVisible({ timeout: 5000 });

      await expectDbFilesContain(page, ['vault-settings-one.json', 'vault-settings-two.json']);
    });
  });

  test.describe('같은 이름 재시도 → (1) suffix 부여 (multi-vault 핵심)', () => {
    test('vault-one 생성 → close → 같은 이름으로 재시도 → vault-one(1).json 생성', async ({ page }) => {
      await createVault(page, { fileName: 'vault-one' });

      await page.reload();
      await page.waitForLoadState('networkidle');
      await page.waitForURL('**/auth', { timeout: 10000 });

      await page.getByRole('button', { name: '첫 화면으로 돌아가기' }).click();
      await confirmMoveToOtherFile(page);
      await page.waitForURL(HOME_URL, { timeout: 5000 });

      await expect(page.getByText('vault-one.json')).toBeVisible({ timeout: 5000 });
      await expect(page.getByTestId('file-list-item')).toHaveCount(1);
      await expectDbFilesContain(page, ['vault-one.json']);

      await createVault(page, { fileName: 'vault-one' });

      await expect(page).toHaveURL(/\/accounts/);

      await expectDbFilesContain(page, ['vault-one(1).json', 'vault-one.json']);

      await page.reload();
      await page.waitForLoadState('networkidle');
      await page.waitForURL('**/auth', { timeout: 10000 });

      await page.getByRole('button', { name: '첫 화면으로 돌아가기' }).click();
      await confirmMoveToOtherFile(page);
      await page.waitForURL(HOME_URL, { timeout: 5000 });
      await expect(page.getByTestId('file-list-item')).toHaveCount(2);
      await expect(page.getByText('vault-one.json', { exact: true })).toBeVisible();
      await expect(page.getByText('vault-one(1).json', { exact: true })).toBeVisible();
    });
  });
});
