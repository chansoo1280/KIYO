import { expect, test, type Page } from '@playwright/test';

type QueryObservation = {
  operation: string;
  scope: string;
  durationMs: number;
  payloadChars: number;
};

async function installQueryProbe(page: Page) {
  await page.addInitScript(() => {
    const observations: QueryObservation[] = [];
    (window as unknown as { fileQueryObservations: QueryObservation[] }).fileQueryObservations = observations;
    for (const [prototype, scope] of [
      [IDBObjectStore.prototype, 'store'],
      [IDBIndex.prototype, 'index'],
    ] as const) {
      for (const operation of ['getAll', 'getAllKeys', 'openKeyCursor', 'count']) {
        const original = Reflect.get(prototype, operation);
        if (typeof original !== 'function') continue;
        Object.defineProperty(prototype, operation, {
          configurable: true,
          writable: true,
          value: function (this: IDBObjectStore | IDBIndex, ...args: unknown[]) {
            const request = Reflect.apply(original, this, args) as IDBRequest;
            const storeName = this instanceof IDBIndex ? this.objectStore.name : this.name;
            if (storeName !== 'files') return request;
            const start = performance.now();
            request.addEventListener('success', () => {
              // Count bytes of synthetic payloads without retaining records.
              const result = request.result as unknown;
              const payloadChars = operation === 'getAll' && Array.isArray(result)
                ? result.reduce((total, record: { fileData?: string }) =>
                    total + (typeof record.fileData === 'string' ? record.fileData.length : 0), 0)
                : 0;
              observations.push({ operation, scope, durationMs: performance.now() - start, payloadChars });
            }, { once: true });
            return request;
          },
        });
      }
    }
  });
}

async function readQueries(page: Page): Promise<QueryObservation[]> {
  return page.evaluate(() => {
    const records = (window as unknown as { fileQueryObservations: QueryObservation[] }).fileQueryObservations;
    return records.splice(0);
  });
}

async function prepareLargeSyntheticVaults(page: Page) {
  await page.evaluate(async () => {
    // The browser context is new and isolated. These are valid empty JSON
    // vaults padded with whitespace, not account credentials.
    const names = ['가족.json', '가족(1).json', '가족(3).json',
      ...Array.from({ length: 9 }, (_, i) => `synthetic-${i}.json`)];
    const open = indexedDB.open('kiyo-db');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const tx = db.transaction('files', 'readwrite');
      const done = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.onerror = () => reject(tx.error);
      });
      const store = tx.objectStore('files');
      for (const fileName of names) {
        store.put({
          id: fileName, fileName, encrypted: false, createdAt: 1, updatedAt: 2,
          fileData: JSON.stringify({
            version: 1, fileName, updatedAt: 2, accounts: [], templates: [], metadata: [],
          }) + ' '.repeat(512 * 1024),
        });
      }
      await done;
    } finally {
      db.close();
    }
  });
}

test('large local vaults: route, allocate suffix, rename collision without repeated body reads', async ({ page }, testInfo) => {
  await installQueryProbe(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'KIYO를 소개합니다' })).toBeVisible();
  const empty = await readQueries(page);
  expect.soft(empty.some(q => q.operation === 'count')).toBe(true);
  expect.soft(empty.filter(q => q.operation === 'getAll')).toHaveLength(0);

  await prepareLargeSyntheticVaults(page);
  // Restart at the normal entry point after the synthetic restored-file fixture.
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '저장된 볼트' })).toBeVisible();
  await expect(page.getByRole('button', { name: '가족(3).json 선택' })).toBeVisible();
  const start = await readQueries(page);
  const routeChecks = start.filter(q => q.operation === 'count').length;
  expect.soft(routeChecks).toBeGreaterThan(0);
  expect.soft(routeChecks).toBeLessThanOrEqual(2);
  // Every effect mount may read the list once (twice in development
  // StrictMode); the route decision itself must never clone its body.
  expect.soft(start.filter(q => q.operation === 'getAll')).toHaveLength(routeChecks);

  await page.getByRole('button', { name: '파일 만들기' }).click();
  await page.getByLabel('파일 이름').fill('가족');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByLabel('PIN 번호').fill('1234');
  await page.getByRole('button', { name: '생성', exact: true }).click();
  await expect(page.getByRole('button', { name: '계정 추가' }).first()).toBeVisible();
  const create = await readQueries(page);
  expect.soft(create.filter(q => q.operation === 'getAll')).toHaveLength(0);
  expect.soft(create.some(q => q.scope === 'store' && ['getAllKeys', 'openKeyCursor'].includes(q.operation))).toBe(true);

  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByRole('link', { name: '파일 관리', exact: true }).click();
  await page.getByRole('button', { name: '파일 이름 변경' }).click();
  const dialog = page.getByRole('dialog', { name: '파일 이름 변경' });
  await expect(dialog.getByLabel('파일 이름')).toHaveValue('가족(2)');
  await dialog.getByLabel('파일 이름').fill('가족(1)');
  await expect(dialog.getByRole('alert')).toHaveText('이미 같은 이름의 파일이 있습니다.');
  await expect(dialog.getByRole('button', { name: '변경' })).toBeDisabled();
  const rename = await readQueries(page);
  expect.soft(rename.filter(q => q.operation === 'getAll')).toHaveLength(0);
  expect.soft(rename.some(q => q.scope === 'index' && ['getAllKeys', 'openKeyCursor'].includes(q.operation))).toBe(true);
  await dialog.getByRole('button', { name: '취소' }).click();

  await page.getByRole('button', { name: '이동', exact: true }).click();
  await page.getByRole('dialog', { name: '다른 파일로 이동' }).getByRole('button', { name: '이동', exact: true }).click();
  const newFile = page.getByRole('button', { name: '가족(2).json 선택' });
  await expect(newFile).toContainText('암호화됨');
  await expect(page.getByRole('button', { name: '가족.json 선택' })).toContainText('PIN 없음');
  await newFile.click();
  await page.getByLabel('PIN 번호').fill('1234');
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page.getByRole('button', { name: '계정 추가' }).first()).toBeVisible();

  await testInfo.attach('synthetic-indexeddb-query-observations', {
    contentType: 'application/json',
    body: JSON.stringify({ empty, start, create, rename }, null, 2),
  });
});
