import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';
import { TEST_PIN } from '../../fixtures/test-data';
import { openSettingsList, openSettingsSection, moveToOtherFile, openRestoreDialog } from '../../utils/settings-helpers';

test('웹에서는 메뉴와 직접 주소에 패스키 관리 화면이 나오지 않는다', async ({ page }) => {
  await page.goto('/');
  await createVault(page, { fileName: 'web-only', encrypted: false });
  await openSettingsList(page);
  await expect(page.getByRole('link', { name: '패스키' })).toHaveCount(0);
  await page.goto('/settings/passkey');
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0);
});

test('합성 Android 상태: 실제 설정 메뉴와 스위치가 이 파일만 변경하고 가이드와 복원 경고가 보인다', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { Capacitor: {
      PluginHeaders: [{ name: 'KiyoPasskey', methods: [{ name: 'getStatus', rtype: 'promise' }, { name: 'openSettings', rtype: 'promise' }] }],
      nativePromise: async (_name: string, method: string) => {
        if (method === 'getStatus') return { supported: true, enabled: false, appList: { verifiedAt: '2026-12-30', stale: false, apps: ['네이버', 'Discord'] } };
        if (method === 'openSettings') return { accepted: false };
        throw new Error('unexpected test method');
      },
    } });
  });
  await page.goto('/');
  await createVault(page, { fileName: 'phone-test' });
  await page.evaluate(() => {
    const cap = (window as unknown as { Capacitor: { getPlatform(): string } }).Capacitor;
    cap.getPlatform = () => 'android';
  });
  await openSettingsList(page);
  await page.getByRole('link', { name: '패스키' }).click();
  await expect(page.getByRole('switch', { name: '패스키 사용 켜짐' })).toBeVisible();
  const requestApp = page.getByRole('link', { name: '지원 앱 추가 요청' });
  await expect(requestApp).toBeVisible();
  await expect(requestApp).toHaveAttribute('href', 'https://github.com/chansoo1280/KIYO/issues/new?template=passkey-app-request.yml');
  await expect(requestApp).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(requestApp).toHaveAttribute('target', '_blank');
  await expect(page.getByText('2026년 12월 30일 기준')).toBeVisible();
  await page.getByRole('button', { name: '지원 앱 목록 보기' }).click();
  const apps = page.getByRole('dialog', { name: '지원 앱 목록' });
  await expect(apps.getByRole('listitem')).toHaveText(['네이버', 'Discord']);
  await apps.getByRole('button', { name: '닫기' }).click();
  await expect(apps).toHaveCount(0);
  await expect(page.getByText('미지원 앱')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
  await expect(page.getByText(/공개 이슈에 민감한 정보는/)).toHaveCount(0);
  await page.getByRole('switch').focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('status', { name: 'Android 저장소 상태' })).toContainText('꺼져 있');
  await page.getByRole('button', { name: 'Android 설정 열기' }).click();
  await expect(page.getByRole('alert')).toContainText('열지 못했습니다');
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await page.getByRole('link', { name: '사용자 가이드' }).click();
  await page.getByText('패스키는 어디에서 쓰고 어떻게 백업합니까?').click();
  await expect(page.getByText(/백업 없이 폰을 잃으면/)).toBeVisible();
  await page.getByText('앱에서 패스키를 사용할 수 없습니다').click();
  await expect(page.getByText(/모든 앱에서 자동으로 사용할 수 있는 건 아닙니다/)).toBeVisible();
  await expect(page.getByText(/인터넷 연결 없이 앱과 사이트의 관계를 확인합니다/)).toBeVisible();
  await expect(page.getByText(/설정 > 패스키 > 지원 앱 추가 요청/)).toBeVisible();
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await moveToOtherFile(page);
  const restore = await openRestoreDialog(page);
  await expect(restore.getByText('백업한 뒤에 만든 패스키는 이 파일에 없습니다.')).toBeVisible();

  const encrypted = await page.evaluate(async (pin) => {
    const path = '/src/crypto/encryption.ts';
    const { createCryptoKey, encryptData }: {
      createCryptoKey(pin: string): Promise<{ key: CryptoKey; salt: Uint8Array }>;
      encryptData(data: unknown, key: CryptoKey, salt: Uint8Array): Promise<unknown>;
    } = await import(path);
    const { key, salt } = await createCryptoKey(pin);
    const createdAt = Date.UTC(2026, 0, 1);
    const names = ['left.example', 'keep.example'];
    return encryptData({ version: 1, fileName: 'ui-sample.json', updatedAt: createdAt, metadata: [], templates: [], accounts: [{
      id: 5, title: 'UI 시험 계정', tags: [], favorite: false, fields: [], templateId: '1', createdAt, updatedAt: createdAt,
      passkeys: names.map(rpId => ({ id: rpId, rpId, rpName: rpId, userName: '사용자', userHandle: 'synthetic', privateKey: 'NOT_A_REAL_KEY_UI_TEST', createdAt })),
    }] }, key, salt);
  }, TEST_PIN);
  await restore.locator('input[type="file"]').setInputFiles({ name: 'ui-sample.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(encrypted)) });
  await restore.getByPlaceholder('4~20자 PIN').fill(TEST_PIN);
  await restore.getByRole('button', { name: '열기' }).click();
  await expect(page.locator('article[role="button"]').filter({ hasText: 'UI 시험 계정' })).toBeVisible();
  await openSettingsList(page);
  await page.getByRole('link', { name: '패스키' }).click();
  await page.getByRole('switch', { name: '패스키 사용 켜짐' }).click();
  await page.evaluate(() => {
    (window as unknown as { Capacitor: { getPlatform(): string } }).Capacitor.getPlatform = () => 'web';
  });
  await openSettingsSection(page, '백업');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  const exportDialog = page.getByRole('dialog');
  await exportDialog.getByLabel('파일 암호화 사용').uncheck();
  await expect(exportDialog.getByRole('status')).toContainText('패스키 2개');
  await exportDialog.getByRole('button', { name: '취소' }).click();
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await page.locator('button[aria-label="계정"]').click();
  await page.locator('article[role="button"]').filter({ hasText: 'UI 시험 계정' }).click();
  await expect(page.getByRole('region', { name: '저장된 패스키' })).toHaveCount(0);
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('패스키도 함께 삭제');
  await page.getByRole('dialog').getByRole('button', { name: '취소' }).click();
  await page.getByRole('dialog', { name: 'UI 시험 계정' }).getByRole('button', { name: '닫기', exact: true }).click();
  await page.evaluate(() => {
    (window as unknown as { Capacitor: { getPlatform(): string } }).Capacitor.getPlatform = () => 'android';
  });
  await page.locator('article[role="button"]').filter({ hasText: 'UI 시험 계정' }).click();
  const section = page.getByRole('region', { name: '저장된 패스키' });
  await expect(section).toContainText('사용이 꺼져 있어');
  await expect(section).toContainText('만든 날짜:');
  await expect(section.getByRole('listitem')).toHaveText([/^1left\.example/, /^2keep\.example/]);
  await expect(section).not.toContainText('NOT_A_REAL_KEY_UI_TEST');
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('패스키도 함께 삭제');
  await page.getByRole('dialog').getByRole('button', { name: '취소' }).click();
  await section.getByRole('button', { name: '1번 left.example 사용자 패스키 삭제' }).click();
  await expect(page.getByRole('dialog')).toContainText('1번 left.example');
  await expect(page.getByRole('dialog')).toContainText('사이트 설정에서 따로 삭제');
  await page.getByRole('dialog').getByRole('button', { name: '삭제' }).click();
  await expect(section.getByText('left.example', { exact: true })).toHaveCount(0);
  await expect(section.getByRole('listitem')).toHaveText([/^1keep\.example/]);

  await page.getByRole('dialog', { name: 'UI 시험 계정' }).getByRole('button', { name: '닫기', exact: true }).click();
  await moveToOtherFile(page);
  await page.getByRole('button', { name: 'ui-sample.json 삭제' }).click();
  await expect(page.getByRole('dialog')).toContainText('패스키가 있으면 함께 삭제');
  await page.getByRole('dialog').getByRole('button', { name: '취소' }).click();
});

test('패스키 행이 늦게 나타나도 윗줄 구분선이 처음부터 다른 구분선과 같은 색이다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    let release: (status: { supported: boolean; enabled: boolean }) => void = () => undefined;
    const status = new Promise(resolve => { release = resolve; });
    Object.assign(window, {
      releasePasskeyStatus: () => release({ supported: true, enabled: false }),
      Capacitor: {
        PluginHeaders: [{ name: 'KiyoPasskey', methods: [{ name: 'getStatus', rtype: 'promise' }] }],
        nativePromise: () => status,
      },
    });
  });
  await page.goto('/');
  await createVault(page, { fileName: 'late-row', encrypted: false });
  await page.evaluate(() => {
    (window as unknown as { Capacitor: { getPlatform(): string } }).Capacitor.getPlatform = () => 'android';
  });
  await openSettingsList(page);
  const autofillRow = page.getByRole('link', { name: '비밀번호 자동완성' });
  await expect(autofillRow).toBeVisible();
  await expect(page.getByRole('link', { name: '패스키' })).toHaveCount(0);
  const dividerColor = await page.getByRole('link', { name: '화면 표시' }).evaluate(row => getComputedStyle(row).borderBottomColor);

  const colors = await autofillRow.evaluate(row => new Promise<string[]>(resolve => {
    const seen = new Set<string>();
    let frames = 0;
    const sample = () => {
      const style = getComputedStyle(row);
      if (style.borderBottomWidth !== '0px') {
        seen.add(style.borderBottomColor);
        frames += 1;
      }
      if (frames < 20) requestAnimationFrame(sample);
      else resolve([...seen]);
    };
    (window as unknown as { releasePasskeyStatus(): void }).releasePasskeyStatus();
    requestAnimationFrame(sample);
  }));

  await expect(page.getByRole('link', { name: '패스키' })).toBeVisible();
  expect(colors).toEqual([dividerColor]);
});
