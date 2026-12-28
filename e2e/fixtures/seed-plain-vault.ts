import type { Page } from "@playwright/test";
import { createVault } from "../utils/vault-creation";

export async function seedPlainVault(page: Page, accounts: unknown[], name = `test-vault-${Date.now()}`): Promise<void> {
  await createVault(page, { fileName: name, encrypted: false });
  await page.reload();
  await page.waitForFunction(() => window.__KIYO_DEBUG__?.getSession?.().initialized === true);
  await page.evaluate(async (items) => {
    const debug = window.__KIYO_DEBUG__!;
    debug.__seedAccounts(items);
    await debug.__requestSave();
    const active = debug.getSession?.().activeFileName;
    const record = active ? await debug.__db?.files?.get(active) : undefined;
    const persisted = record ? JSON.parse(record.fileData).accounts : undefined;
    if (!Array.isArray(persisted) || persisted.length !== items.length || debug.getAccountStore?.().accountsCount !== items.length) {
      throw new Error("Synthetic test fixture was not persisted after vault hydration");
    }
  }, accounts);
}
