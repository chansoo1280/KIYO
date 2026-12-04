import { type Page } from '@playwright/test';

export interface CreateVaultOptions {
  fileName?: string;
  pin?: string;
  encrypted?: boolean;
  navigateToPage?: boolean;
}

const DEFAULT_PIN = '1234';

export async function createVault(
  page: Page,
  options: CreateVaultOptions = {},
): Promise<{ fileName: string; pin?: string; encrypted: boolean }> {
  const {
    fileName = `test-vault-${Date.now()}`,
    pin = DEFAULT_PIN,
    encrypted = true,
    navigateToPage = true,
  } = options;

  if (navigateToPage) {
    const link = page.getByTestId('create-vault-link');
    if ((await link.count()) > 0) {
      await link.first().click();
    } else {
      await page.goto('/create-vault');
    }
    await page.waitForURL('**/create-vault', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
  }

  const nameInput = page.getByTestId('create-vault-name-input');
  await nameInput.waitFor({ state: 'visible', timeout: 5000 });
  await nameInput.fill(fileName);
  await page.getByTestId('create-vault-next').click();

  if (encrypted) {
    const pinInput = page.getByTestId('create-vault-pin-input');
    await pinInput.waitFor({ state: 'visible', timeout: 5000 });
    await pinInput.fill(pin);
    await page.getByTestId('create-vault-submit').click();
  } else {
    const skipButton = page.getByTestId('create-vault-skip-pin');
    await skipButton.waitFor({ state: 'visible', timeout: 5000 });
    await skipButton.click();
  }

  await page.waitForURL('**/accounts', { timeout: 10000 });
  await page.waitForLoadState('networkidle');

  return { fileName, pin: encrypted ? pin : undefined, encrypted };
}
