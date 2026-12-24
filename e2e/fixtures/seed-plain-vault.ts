import type { Page } from "@playwright/test";
import { createVault } from "../utils/vault-creation";

export async function seedPlainVault(page: Page, accounts: unknown[], name = `test-vault-${Date.now()}`): Promise<void> {
  await createVault(page, { fileName: name, encrypted: false });
  await page.evaluate(async (items) => {
    const debug = window.__KIYO_DEBUG__!;
    debug.__seedAccounts(items);
    await debug.__requestSave();
  }, accounts);
}
