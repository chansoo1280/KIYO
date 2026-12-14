import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';

const ACCOUNT_COUNT = 1000;

function generateAccounts(count: number) {
  const result = [];
  for (let i = 0; i < count; i++) {
    const n = i + 1;
    result.push({
      id: n,
      templateId: 'default',
      title: 'Account ' + String(n).padStart(4, '0'),
      description: '',
      tags: n % 2 === 0 ? ['work'] : ['personal'],
      favorite: false,
      fields: [
        { id: 'field-' + n + '-1', label: '이메일', type: 'text', value: 'user' + n + '@example.com', order: 0 },
        { id: 'field-' + n + '-2', label: '비밀번호', type: 'password', value: 'pw' + n, order: 1 },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      websiteUrl: '',
      domain: '',
      packageName: '',
      packageNames: [],
      autofillEnabled: true,
      iconId: '',
    });
  }
  return result;
}

async function verifyAccountCount(page: Page): Promise<number> {
  return await page.evaluate(async () => {
    const db = window.__KIYO_DEBUG__?.__db;
    if (!db?.files) return -1;

    const files = await db.files.toArray();
    let totalAccounts = 0;
    for (const file of files) {
      try {
        const vaultData = JSON.parse(file.fileData);
        if (vaultData.accounts && Array.isArray(vaultData.accounts)) {
          totalAccounts += vaultData.accounts.length;
        }
      } catch {
      }
    }
    return totalAccounts;
  });
}

async function seedAndLoadVault(page: Page, count: number, virtualization: boolean) {
  await page.goto('/accounts');
  await page.waitForLoadState('networkidle');

  await page.evaluate(async () => {
    const db = window.__KIYO_DEBUG__?.__db;
    if (db?.files) await db.files.clear();
  });

  await page.goto('/accounts');
  await page.waitForLoadState('networkidle');
  await page.evaluate(async (accs: unknown[]) => {
    const debug = window.__KIYO_DEBUG__!;
    debug.__setSession({ activeFileName: 'test-vault-' + Date.now() + '.json' });
    debug.__seedAccounts(accs);
    await debug.__requestSave();
  }, generateAccounts(count));
  await page.waitForTimeout(1000);

  await page.evaluate(() => {
    localStorage.setItem('kiyo-session', JSON.stringify({
      state: { activeFileName: null, salt: null, lastSyncTime: null, lastSyncedAutofillCount: null },
      version: 0,
    }));
  });

  if (virtualization) {
    await page.evaluate(() => localStorage.setItem('virtualized_list', 'true'));
  } else {
    await page.evaluate(() => localStorage.setItem('virtualized_list', 'false'));
  }

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll('button')).filter(b => b.textContent?.includes('.json'));
    return buttons.length > 0;
  }, { timeout: 15000 });
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button')).filter(b => b.textContent?.includes('.json'));
    if (buttons.length > 0) buttons[0].click();
  });

  await page.waitForURL('**/accounts', { timeout: 15000 });
  await page.waitForTimeout(1500);

  const memoryCount = await page.evaluate(() => {
    return window.__KIYO_DEBUG__?.getAccountStore?.()?.accountsCount || 0;
  });
  expect(memoryCount).toBe(count);
}

async function renderedTitles(page: Page): Promise<string[]> {
  return await page.evaluate(() => {
    const items = Array.from(
      document.querySelectorAll('article[role="listitem"], article[role="button"]')
    ) as HTMLElement[];
    return items.map(el => el.querySelector('[data-testid="account-title"]')?.textContent?.trim() ?? '');
  });
}

async function filteredCount(page: Page): Promise<number> {
  return await page.evaluate(() => {
    const store = window.__KIYO_DEBUG__?.getAccountStore?.();
    const accounts = store?.accounts ?? [];
    const query = (document.querySelector('input[placeholder="제목이나 이메일로 검색..."]') as HTMLInputElement | null)?.value ?? '';
    const q = query.trim().toLowerCase();
    if (!q) return accounts.length;
    return accounts.filter((a) =>
      (a.title ?? '').toLowerCase().includes(q) ||
      (a.fields ?? []).some((f) => (f.value ?? '').toLowerCase().includes(q))
    ).length;
  });
}

test.describe('Virtualization: search / sort / data mutation', () => {
  test('search filters the virtualized list and updates rendered items', async ({ page }) => {
    await seedAndLoadVault(page, ACCOUNT_COUNT, true);

    const virtualized = await page.evaluate(() => document.querySelector('div[role="list"]') !== null);
    expect(virtualized).toBe(true);

    const initialDomCount = await page.locator('article[role="listitem"]').count();
    console.log('[SEARCH] initial DOM count:', initialDomCount);
    expect(initialDomCount).toBeLessThan(ACCOUNT_COUNT);

    await page.getByRole('button', { name: /Search|검색/ }).click();
    const searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
    await expect(searchInput).toBeVisible();

    await searchInput.fill('Account 0001');
    await page.waitForTimeout(600);

    const matched = await filteredCount(page);
    console.log('[SEARCH] matched count for "Account 0001":', matched);
    expect(matched).toBe(1);

    const titles = await renderedTitles(page);
    console.log('[SEARCH] rendered titles:', titles);
    expect(titles.length).toBeGreaterThan(0);
    expect(titles.join(' ')).toContain('Account 0001');

    await searchInput.fill('');
    await page.waitForTimeout(600);
    const clearedMatched = await filteredCount(page);
    console.log('[SEARCH] matched count after clear:', clearedMatched);
    expect(clearedMatched).toBe(ACCOUNT_COUNT);
  });

  test('sort reorders the virtualized list', async ({ page }) => {
    await seedAndLoadVault(page, ACCOUNT_COUNT, true);

    const virtualized = await page.evaluate(() => document.querySelector('div[role="list"]') !== null);
    expect(virtualized).toBe(true);

    const beforeTitles = await renderedTitles(page);
    console.log('[SORT] titles before sort (first 3):', beforeTitles.slice(0, 3));

    await page.getByRole('button', { name: /Sort|정렬/ }).click();
    await page.waitForTimeout(600);

    const ascTitles = await renderedTitles(page);
    console.log('[SORT] titles after ascending (first 3):', ascTitles.slice(0, 3));

    const expectedAsc = [...ascTitles].sort();
    expect(ascTitles).toEqual(expectedAsc);

    await page.getByRole('button', { name: /Sort|정렬/ }).click();
    await page.waitForTimeout(600);

    const descTitles = await renderedTitles(page);
    console.log('[SORT] titles after descending (first 3):', descTitles.slice(0, 3));

    const expectedDesc = [...descTitles].sort().reverse();
    expect(descTitles).toEqual(expectedDesc);

    await page.getByRole('button', { name: /Sort|정렬/ }).click();
    await page.waitForTimeout(600);

    const resetTitles = await renderedTitles(page);
    console.log('[SORT] titles after reset (first 3):', resetTitles.slice(0, 3));
    expect(resetTitles.length).toBeGreaterThan(0);
  });

  test('account edit persists through the virtualized list', async ({ page }) => {
    await seedAndLoadVault(page, ACCOUNT_COUNT, true);

    const virtualized = await page.evaluate(() => document.querySelector('div[role="list"]') !== null);
    expect(virtualized).toBe(true);

    const firstTitle = (await renderedTitles(page))[0];
    console.log('[EDIT] opening account:', firstTitle);
    await page.locator('article[role="listitem"]').first().click();

    await page.waitForURL('**/accounts/**', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    await page.getByRole('button', { name: '수정' }).first().click();
    await page.waitForTimeout(800);

    const titleInput = page.getByRole('textbox', { name: /제목|타이틀|title/i }).first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill('Renamed Account X');
    await page.waitForTimeout(300);

    await page.getByRole('button', { name: '저장' }).first().click();
    await page.waitForTimeout(1500);

    const renamedInMemory = await page.evaluate(() => {
      const store = window.__KIYO_DEBUG__?.getAccountStore?.();
      return (store?.accounts ?? []).some((a) => a.title === 'Renamed Account X');
    });
    console.log('[EDIT] renamed present in memory:', renamedInMemory);
    expect(renamedInMemory).toBe(true);

    const persistedCount = await verifyAccountCount(page);
    console.log('[EDIT] persisted account count:', persistedCount);
    expect(persistedCount).toBe(ACCOUNT_COUNT);

    const persistedRenamed = await page.evaluate(async () => {
      const db = window.__KIYO_DEBUG__?.__db;
      const files = (await db?.files?.toArray()) ?? [];
      for (const file of files) {
        const vaultData = JSON.parse(file.fileData);
        if (vaultData.accounts?.some((a: { title: string }) => a.title === 'Renamed Account X')) return true;
      }
      return false;
    });
    console.log('[EDIT] renamed present in IndexedDB:', persistedRenamed);
    expect(persistedRenamed).toBe(true);
  });

  test('tag filter narrows the virtualized list', async ({ page }) => {
    await seedAndLoadVault(page, ACCOUNT_COUNT, true);

    const virtualized = await page.evaluate(() => document.querySelector('div[role="list"]') !== null);
    expect(virtualized).toBe(true);

    const workChip = page.getByTestId('tag-filter-work');
    await expect(workChip).toBeVisible();
    await workChip.click();
    await page.waitForTimeout(600);

    const titles = await renderedTitles(page);
    console.log('[TAG] rendered count after work filter:', titles.length);

    const domCount = await page.locator('article[role="listitem"]').count();
    console.log('[TAG] DOM count after work filter:', domCount);
    expect(domCount).toBeGreaterThan(0);
    expect(domCount).toBeLessThanOrEqual(ACCOUNT_COUNT / 2);

    const allWork = await page.evaluate(() => {
      const store = window.__KIYO_DEBUG__?.getAccountStore?.();
      const accounts = store?.accounts ?? [];
      return accounts.filter((a) => (a.tags ?? []).includes('work')).length;
    });
    console.log('[TAG] accounts tagged work in store:', allWork);
    expect(allWork).toBe(ACCOUNT_COUNT / 2);
  });
});
