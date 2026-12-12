import { test, expect } from '@playwright/test';

const ACCOUNT_COUNT = 1000;

function generateAccounts(count: number) {
  const result = [];
  for (let i = 0; i < count; i++) {
    result.push({
      id: i + 1,
      templateId: 'default',
      title: 'Account ' + (i + 1),
      description: '',
      tags: ['work', 'personal'],
      favorite: i === 0,
      fields: [
        { id: 'field-' + i + '-1', label: '이메일', type: 'text', value: 'user' + (i + 1) + '@example.com', order: 0 },
        { id: 'field-' + i + '-2', label: '비밀번호', type: 'password', value: 'pw' + (i + 1), order: 1 },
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

async function verifyAccountCount(page: any): Promise<number> {
  return await page.evaluate(async () => {
    const db = (window as any).__KIYO_DEBUG__?.__db;
    if (!db?.files) return -1;

    const files = await db.files.toArray();
    if (files.length === 0) return 0;

    let totalAccounts = 0;
    for (const file of files) {
      try {
        const vaultData = JSON.parse(file.fileData);
        if (vaultData.accounts && Array.isArray(vaultData.accounts)) {
          totalAccounts += vaultData.accounts.length;
        }
      } catch (e) {
        // Ignore parse errors
      }
    }
    return totalAccounts;
  });
}

/** Seed N accounts, then load the vault through the app's real vault-selection flow. */
async function seedAndLoadVault(page: any, count: number, virtualization: boolean) {
  await page.goto('/accounts?debug=1');
  await page.waitForLoadState('networkidle');

  // Clear IndexedDB so each run starts from a known state
  await page.evaluate(async () => {
    const db = (window as any).__KIYO_DEBUG__?.__db;
    if (db?.files) await db.files.clear();
  });

  // Seed
  await page.goto('/accounts?debug=1');
  await page.waitForLoadState('networkidle');
  await page.evaluate(async (accs: unknown[]) => {
    const debug = (window as any).__KIYO_DEBUG__;
    debug.__setSession({ activeFileName: 'test-vault-' + Date.now() + '.json' });
    debug.__seedAccounts(accs);
    await debug.__requestSave();
  }, generateAccounts(count));
  await page.waitForTimeout(1000);

  // IndexedDB persistence check
  const indexedDBCount = await verifyAccountCount(page);
  console.log('[VERIFY] IndexedDB account count:', indexedDBCount);
  expect(indexedDBCount).toBe(count);

  // Force vault list to appear (clear session so app does not auto-load)
  await page.evaluate(() => {
    localStorage.setItem('kiyo-session', JSON.stringify({
      state: { activeFileName: null, salt: null, lastSyncTime: null, lastSyncedAutofillCount: null },
      version: 0,
    }));
  });

  // Set virtualization flag BEFORE navigation so the hook reads it on mount
  if (virtualization) {
    await page.evaluate(() => localStorage.setItem('virtualized_list', 'true'));
  } else {
    await page.evaluate(() => localStorage.removeItem('virtualized_list'));
  }

  await page.goto('/?debug=1');
  await page.waitForLoadState('networkidle');

  // Click vault button (app's real vault selection flow)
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

  // In-memory count
  const memoryCount = await page.evaluate(() => {
    return (window as any).__KIYO_DEBUG__?.getAccountStore?.()?.accountsCount || 0;
  });
  console.log('[VERIFY] In-memory account count:', memoryCount);
  expect(memoryCount).toBe(count);
}

test.describe('Virtualization Effect Verification (1000 accounts)', () => {
  test('Baseline: Virtualization OFF renders all accounts', async ({ page }) => {
    await seedAndLoadVault(page, ACCOUNT_COUNT, false);

    const domCount = await page.locator('article[role="button"]').count();
    console.log('[VERIFY] DOM count (Baseline):', domCount);
    expect(domCount).toBe(ACCOUNT_COUNT);

    const virtualized = await page.evaluate(() => document.querySelector('div[role="list"]') !== null);
    console.log('[VERIFY] Virtualized list present:', virtualized);
    expect(virtualized).toBe(false);
  });

  test('Treatment: Virtualization ON limits rendered DOM', async ({ page }) => {
    await seedAndLoadVault(page, ACCOUNT_COUNT, true);

    // Virtualized list uses role="list" / role="listitem"
    const virtualized = await page.evaluate(() => document.querySelector('div[role="list"]') !== null);
    console.log('[VERIFY] Virtualized list present:', virtualized);
    expect(virtualized).toBe(true);

    const domCount = await page.locator('article[role="listitem"]').count();
    console.log('[VERIFY] DOM count (Treatment):', domCount);
    expect(domCount).toBeGreaterThan(0);
    expect(domCount).toBeLessThan(ACCOUNT_COUNT);

    // Scroll inside the list container and verify new accounts render
    const scrollArea = page.getByTestId('account-list-scroll-area');
    await expect(scrollArea).toBeVisible();

    const firstTitleBefore = await page.locator('article[role="listitem"]').first().innerText();

    await scrollArea.evaluate((el) => { el.scrollTop = 50000; });
    await page.waitForTimeout(800);

    const firstTitleAfter = await page.locator('article[role="listitem"]').first().innerText();
    const domAfterScroll = await page.locator('article[role="listitem"]').count();

    console.log('[VERIFY] first title before:', firstTitleBefore.slice(0, 30).replace(/\n/g, ' '));
    console.log('[VERIFY] first title after :', firstTitleAfter.slice(0, 30).replace(/\n/g, ' '));
    console.log('[VERIFY] DOM count after scroll:', domAfterScroll);

    expect(firstTitleAfter).not.toBe(firstTitleBefore);
    expect(domAfterScroll).toBeLessThan(ACCOUNT_COUNT);

    // Last account must be reachable
    await scrollArea.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(800);
    const lastTitle = await page.locator('article[role="listitem"]').last().innerText();
    console.log('[VERIFY] last account text:', lastTitle.slice(0, 40).replace(/\n/g, ' '));
    expect(lastTitle).toContain('Account 1000');
  });
});
