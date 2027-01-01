import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';
import { openSettingsSection } from '../../utils/settings-helpers';

test('앱 정보에서 DataStore 전이 라이브러리 고지 전문을 연다', async ({ page }) => {
  await page.goto('/');
  await createVault(page, { fileName: 'licenses-test', encrypted: false });
  await openSettingsSection(page, '앱 정보');
  await page.getByRole('button', { name: '오픈소스 라이선스 보기' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '오픈소스 라이선스' })).toBeVisible();

  const android = page.getByRole('region', { name: 'Android 라이브러리' });
  const okio = android.locator('details').filter({ hasText: 'Okio' });
  await expect(okio).toHaveCount(1);
  await expect(okio.locator('summary')).toContainText('3.4.0');
  await expect(okio.locator('summary')).toContainText('Apache-2.0');
  await okio.locator('summary').click();
  await expect(okio.locator('pre')).toBeVisible();
  await expect(okio.locator('pre')).toContainText('Square, Inc.');
  await expect(okio.locator('pre')).toContainText('Apache License');

  const protobuf = android.locator('details').filter({ hasText: 'Protocol Buffers (DataStore에 포함)' });
  await expect(protobuf).toHaveCount(1);
  await expect(protobuf.locator('summary')).toContainText('4.28.2');
  await expect(protobuf.locator('summary')).toContainText('BSD-3-Clause');
  await protobuf.locator('summary').click();
  await expect(protobuf.locator('pre')).toBeVisible();
  await expect(protobuf.locator('pre')).toContainText('Copyright 2008 Google Inc.');
  await expect(protobuf.locator('pre')).toContainText('Redistributions in binary form');
});
