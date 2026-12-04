import { test as base, type Page } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Playwright fixture 컨텍스트 타입을 느슨하게 둔다
type FixtureContext = any;

export async function clearIndexedDB(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const databases = await indexedDB.databases();

    await Promise.all(
      databases.map(db =>
        new Promise<void>(resolve => {
          if (!db.name) {
            resolve();
            return;
          }
          const request = indexedDB.deleteDatabase(db.name);
          request.onsuccess = () => resolve();
          request.onerror = () => resolve();
        })
      )
    );
  });
}

export const test = base.extend<{ page: Page }>({
  page: async ({ page }: FixtureContext, fn: (page: Page) => Promise<void>) => {
    await fn(page);
  },
});