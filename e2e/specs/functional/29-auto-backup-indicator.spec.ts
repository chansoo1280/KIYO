import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { HomePage } from '../../pages/HomePage';

type SyncStatus = 'idle' | 'syncing' | 'synced';

const setBackupState = (page: Page, syncStatus: SyncStatus) =>
  page.evaluate(async (status) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { useSettingsStore } = await load('/src/store/settingsStore.ts');
    const { useAutoBackupStatusStore } = await load('/src/store/autoBackupStatusStore.ts');
    const { useAccountStore } = await load('/src/store/accountStore.ts');
    useSettingsStore.setState({ autoBackupEnabled: true });
    useAutoBackupStatusStore.setState({ status: status === 'synced' ? 'ok' : 'idle' });
    useAccountStore.setState({ syncStatus: status });
  }, syncStatus);

const box = async (page: Page, selector: string) => {
  const result = await page.locator(selector).first().boundingBox();
  if (!result) throw new Error(`${selector} 위치를 찾을 수 없습니다.`);
  return result;
};

const layout = async (page: Page) => ({
  title: await box(page, '[data-testid="accounts-header-title"]'),
  search: await box(page, 'button[aria-label="Search"]'),
  sort: await box(page, 'button[aria-label="Sort"]'),
  add: await box(page, '[data-guide="add-account"]'),
});

test.describe('자동 백업 상태 표시 위치', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('진행 중과 완료 표시가 오른쪽 위 구석에 나오고 머리글과 목록을 밀지 않는다', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await new HomePage(page).createFile('test-backup-indicator', true, TEST_PIN);

    await setBackupState(page, 'idle');
    const indicator = page.getByTestId('auto-backup-indicator');
    await expect(indicator).toHaveCount(0);
    const before = await layout(page);

    for (const [status, text] of [['syncing', '자동 백업 중…'], ['synced', '자동 백업됨']] as const) {
      await setBackupState(page, status);
      await expect(indicator).toHaveText(text);
      expect(await layout(page)).toEqual(before);

      const shown = await box(page, '[data-testid="auto-backup-indicator"]');
      expect(shown.x + shown.width).toBeCloseTo(before.sort.x + before.sort.width, 0);
      expect(shown.y).toBeGreaterThanOrEqual(0);
      expect(shown.y + shown.height).toBeLessThanOrEqual(before.sort.y);
    }
  });
});
