import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';
import { openSettingsList } from '../../utils/settings-helpers';

test('이미 켜진 생체인증 스위치는 화면을 열 때 움직이지 않고, 직접 누를 때만 움직인다', async ({ page }) => {
  await page.addInitScript(() => {
    const moves: string[] = [];
    document.addEventListener('transitionrun', event => {
      if ((event.target as Element).closest('[role="switch"]')) moves.push(event.propertyName);
    });
    Object.assign(window, {
      switchMoves: moves,
      Capacitor: {
        PluginHeaders: [{ name: 'KiyoSecureKey', methods: ['hasKey', 'isBiometryAvailable', 'deleteKey'].map(name => ({ name, rtype: 'promise' })) }],
        nativePromise: async (_name: string, method: string) => {
          if (method === 'hasKey') {
            await new Promise(resolve => setTimeout(resolve, 300));
            return { exists: true };
          }
          if (method === 'isBiometryAvailable') return { available: true, type: 'fingerprint' };
          return {};
        },
      },
    });
  });
  const moves = () => page.evaluate(() => (window as unknown as { switchMoves: string[] }).switchMoves);

  await page.goto('/');
  await createVault(page, { fileName: 'switch-test' });
  await openSettingsList(page);
  await page.getByRole('link', { name: '잠금·인증' }).click();
  const toggle = page.getByRole('switch', { name: /생체인증 로그인/ });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.waitForTimeout(300);
  expect(await moves()).toEqual([]);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect.poll(moves).not.toEqual([]);
});
