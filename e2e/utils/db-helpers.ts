import { expect, type Page } from '@playwright/test';

export async function expectDbFilesContain(
  page: Page,
  expectedFileNames: string[],
): Promise<void> {
  const actualFileNames = await page.evaluate(async () => {
    const db = await indexedDB.open('kiyo-db');
    return new Promise<string[]>((resolve, reject) => {
      db.onsuccess = () => {
        const tx = db.result.transaction('files', 'readonly');
        const store = tx.objectStore('files');
        const req = store.getAll();
        req.onsuccess = () => {
          const files = req.result as Array<{ fileName: string }>;
          resolve(files.map((f) => f.fileName));
        };
        req.onerror = () => reject(req.error);
      };
      db.onerror = () => reject(db.error);
    });
  });

  for (const name of expectedFileNames) {
    expect(actualFileNames).toContain(name);
  }
}

export async function expectStoresReset(
  page: Page,
  context: string = 'unknown',
): Promise<void> {
  const state = await page.evaluate(() => {
    return {
      activeFileName: localStorage.getItem('kiyo-active-file'),
      hasCryptoKey: false,
    };
  });

  expect(state.activeFileName, `${context}: activeFileName should be cleared`).toBeNull();
}
