import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';
import { openSettingsList } from '../../utils/settings-helpers';

interface Device { active: boolean; statusDelay: number; chromeDelay: number; resume(): void }
type DeviceWindow = Window & { device: Device; layouts: string[]; Capacitor: { getPlatform(): string } };

const ACTIVE = '"active":true';

async function openVault(page: Page, active: boolean) {
  await page.addInitScript((initial) => {
    const listeners: ((state: { isActive: boolean }) => void)[] = [];
    const device = { active: initial, statusDelay: 100, chromeDelay: 300, resume: () => listeners.forEach(listener => listener({ isActive: true })) };
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    const plugin = (name: string, methods: string[]) => ({ name, methods: methods.map(method => ({ name: method, rtype: 'promise' })) });
    Object.assign(window, {
      androidBridge: { postMessage: () => undefined },
      device,
      Capacitor: {
        PluginHeaders: [
          plugin('KiyoAutofill', ['isAutofillEnabled', 'getChromeAutofillStatus', 'syncAccountsFromReact', 'clearAllAccounts', 'getSaveRequest', 'setSavePromptAllowed', 'setKeyboardSuggestionsAllowed']),
          plugin('KiyoSecureKey', ['hasKey', 'isBiometryAvailable', 'deleteKey']),
          plugin('KiyoPasskey', ['getStatus', 'getPendingRequest', 'publishVaultState']),
          { name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'callback' }, { name: 'getState', rtype: 'promise' }, { name: 'getLaunchUrl', rtype: 'promise' }] },
        ],
        nativeCallback: (_name: string, method: string, options: { eventName: string }, callback: (state: { isActive: boolean }) => void) => {
          if (method === 'addListener' && options.eventName === 'appStateChange') listeners.push(callback);
          return 'id';
        },
        nativePromise: async (_name: string, method: string) => {
          if (method === 'isAutofillEnabled') {
            const now = device.active;
            await wait(device.statusDelay);
            return { enabled: now, isOurService: now, saveSupported: true, keyboardSuggestionsSupported: true };
          }
          if (method === 'getChromeAutofillStatus') { await wait(device.chromeDelay); return { status: 'off' }; }
          if (method === 'syncAccountsFromReact') return { success: true, syncedCount: 0, errorCount: 0 };
          if (method === 'hasKey') return { exists: false };
          if (method === 'isBiometryAvailable') return { available: false, type: 'none' };
          if (method === 'getStatus') return { supported: true, enabled: true };
          if (method === 'getSaveRequest') return { id: null, expired: false };
          if (method === 'getPendingRequest') return { request: null };
          return { accepted: true, success: true, isActive: true };
        },
      },
    });
  }, active);
  await page.goto('/');
  await createVault(page, { fileName: 'layout-test' });
  await openSettingsList(page);
  await page.getByRole('link', { name: '비밀번호 자동완성' }).click();
  await page.getByRole('switch', { name: '자동완성 사용 꺼짐' }).click();
  await expect(page.getByText('자동완성 서비스')).toBeVisible();
  await expect(page.getByRole('button', { name: '동기화', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await expect(page.getByRole('link', { name: '비밀번호 자동완성' })).toBeVisible();
}

const recordLayouts = (page: Page) => page.evaluate(() => {
  const target = window as unknown as DeviceWindow;
  target.layouts = [];
  const sample = () => {
    const heading = document.querySelector('h1')?.textContent;
    const box = document.querySelector('main section > div');
    if (heading === '비밀번호 자동완성' && box) {
      const layout = JSON.stringify({
        active: box.textContent?.includes('KIYO 자동완성 활성화됨'),
        rows: [...box.children].map(row => Math.round(row.getBoundingClientRect().top)),
        faded: [...box.querySelectorAll('button')].filter(button => getComputedStyle(button).opacity !== '1').length,
      });
      if (target.layouts.at(-1) !== layout) target.layouts.push(layout);
    }
    requestAnimationFrame(sample);
  };
  sample();
});

const openAndMeasure = async (page: Page) => {
  await page.getByRole('link', { name: '비밀번호 자동완성' }).click();
  await expect(page.getByText('Chrome 자동완성', { exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  return page.evaluate(() => (window as unknown as DeviceWindow).layouts);
};

test('자동완성 설정을 열면 처음 그린 줄 위치가 그대로 유지된다', async ({ page }) => {
  await openVault(page, true);
  await recordLayouts(page);
  const layouts = await openAndMeasure(page);
  expect(layouts).toHaveLength(1);
  expect(layouts[0]).toContain(ACTIVE);
});

test('Android 설정에서 KIYO를 켜고 돌아온 직후 열어도 줄이 움직이지 않는다', async ({ page }) => {
  await openVault(page, false);
  await recordLayouts(page);
  await page.evaluate(() => {
    const { device } = window as unknown as DeviceWindow;
    device.active = true;
    device.resume();
  });
  const layouts = await openAndMeasure(page);
  expect(layouts).toHaveLength(1);
  expect(layouts[0]).toContain(ACTIVE);
});
