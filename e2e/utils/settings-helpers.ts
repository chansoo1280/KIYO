import { type Locator, type Page, expect } from '@playwright/test';

export type SettingsSectionName = '잠금·인증' | '파일 관리' | '백업' | '화면 표시' | '비밀번호 자동완성' | '앱 정보';

const SECTION_PATHS: Record<SettingsSectionName, string> = {
  '잠금·인증': '/settings/security',
  '파일 관리': '/settings/file',
  '백업': '/settings/data',
  '화면 표시': '/settings/display',
  '비밀번호 자동완성': '/settings/autofill',
  '앱 정보': '/settings/about',
};

export async function leaveSettingsDetail(page: Page): Promise<void> {
  for (let i = 0; i < 3 && /\/settings\/.+/.test(new URL(page.url()).pathname); i++) {
    await page.getByRole('button', { name: '뒤로 가기' }).first().click();
    await page.waitForLoadState('networkidle');
  }
}

export async function openSettingsList(page: Page): Promise<void> {
  await leaveSettingsDetail(page);
  const settingsTab = page.locator('button[aria-label="설정"]').first();
  await settingsTab.waitFor({ state: 'visible', timeout: 10000 });
  await settingsTab.click();
  await page.waitForURL(/\/settings$/, { timeout: 5000 });
  await page.waitForLoadState('networkidle');
}

export async function openSettingsSection(page: Page, name: SettingsSectionName): Promise<void> {
  await openSettingsList(page);
  await page.getByRole('link', { name, exact: true }).click();
  await page.waitForURL(`**${SECTION_PATHS[name]}`, { timeout: 5000 });
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 5000 });
  await page.waitForLoadState('networkidle');
}

export async function confirmMoveToOtherFile(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog').filter({ hasText: '다른 파일로 이동' });
  await expect(dialog).toBeVisible({ timeout: 5000 });
  await dialog.getByRole('button', { name: '이동', exact: true }).click();
}

export async function moveToOtherFile(page: Page): Promise<void> {
  await openSettingsSection(page, '파일 관리');
  await page.getByRole('button', { name: '이동', exact: true }).click();
  await confirmMoveToOtherFile(page);
}

export async function openRestoreDialog(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: '파일 선택' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: '파일 열기' });
  await expect(dialog).toBeVisible({ timeout: 5000 });
  return dialog;
}
