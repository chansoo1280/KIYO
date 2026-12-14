import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCOUNT_COUNTS = [100, 500, 1000, 2000, 5000];
const STORAGE_STATE = path.join(__dirname, '../../.auth/seed-verification-auth.json');

const authDir = path.dirname(STORAGE_STATE);
if (!fs.existsSync(authDir)) {
  fs.mkdirSync(authDir, { recursive: true });
}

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

test.describe('Seeding Verification', () => {
  test.describe.configure({ retries: 0 });
  
  for (let i = 0; i < ACCOUNT_COUNTS.length; i++) {
    const count = ACCOUNT_COUNTS[i];
    test.use({ storageState: undefined }); // Don't use setup storage state for fresh seeding
    
    test('seeds ' + count + ' accounts correctly', async ({ page }) => {
      await page.goto('/accounts?debug=1');
      await page.waitForLoadState('networkidle');

      const accounts = generateAccounts(count);

      await page.evaluate(async (accs) => {
        const debug = window.__KIYO_DEBUG__!;
        debug.__setSession({ activeFileName: 'test-vault-' + Date.now() + '.json' });
        debug.__seedAccounts(accs);
        await debug.__requestSave();
      }, accounts);

      await page.waitForTimeout(1000);

      const indexedDBCount = await page.evaluate(async () => {
        const db = window.__KIYO_DEBUG__?.__db;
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
          } catch {
          }
        }
        return totalAccounts;
      });
      console.log('[VERIFY] Account count for ' + count + ': ' + indexedDBCount);
      expect(indexedDBCount).toBe(count);

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForLoadState('networkidle');
      
      try {
        await page.waitForFunction(async () => {
          const store = window.__KIYO_DEBUG__?.getAccountStore?.();
          return store && store.accountsCount > 0;
        }, { timeout: 5000 });
      } catch {
        console.log('[VERIFY] App does not auto-load vault on reload (expected)');
      }

      const memoryCount = await page.evaluate(function() {
        return window.__KIYO_DEBUG__?.getAccountStore?.()?.accountsCount || 0;
      });
      console.log('[VERIFY] Memory count for ' + count + ': ' + memoryCount);

      const domCount = await page.locator('article[role="button"]').count();
      console.log('[VERIFY] DOM count for ' + count + ': ' + domCount);
    });
  }
});

test.describe('Storage State Round-trip (uses setup storage state)', () => {
  test('saves and restores IndexedDB correctly', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      const accounts = generateAccounts(500);
      await page.goto('/accounts?debug=1');
      await page.waitForLoadState('networkidle');

      await page.evaluate(async function(accs) {
        const debug = window.__KIYO_DEBUG__!;
        debug.__setSession({ activeFileName: 'test-vault-' + Date.now() + '.json' });
        debug.__seedAccounts(accs);
        await debug.__requestSave();
      }, accounts);

      await page.waitForTimeout(1000);

      const beforeCount = await page.evaluate(async () => {
        const db = window.__KIYO_DEBUG__?.__db;
        if (!db?.files) return -1;
        const files = await db.files.toArray();
        let total = 0;
        for (const file of files) {
          try {
            const vaultData = JSON.parse(file.fileData);
            if (vaultData.accounts && Array.isArray(vaultData.accounts)) {
              total += vaultData.accounts.length;
            }
          } catch {}
        }
        return total;
      });
      expect(beforeCount).toBe(500);

      await context.storageState({ path: STORAGE_STATE, indexedDB: true });
      console.log('[STORAGE] State saved with IndexedDB');

      await context.close();
      const newContext = await browser.newContext({ storageState: STORAGE_STATE });
      const newPage = await newContext.newPage();

      await newPage.goto('/accounts');
      await newPage.waitForLoadState('networkidle');

      await newPage.waitForFunction(async () => {
        const store = window.__KIYO_DEBUG__?.getAccountStore?.();
        return store && store.accountsCount > 0;
      }, { timeout: 15000 });

      const afterCount = await newPage.evaluate(async () => {
        const db = window.__KIYO_DEBUG__?.__db;
        if (!db?.files) return -1;
        const files = await db.files.toArray();
        let total = 0;
        for (const file of files) {
          try {
            const vaultData = JSON.parse(file.fileData);
            if (vaultData.accounts && Array.isArray(vaultData.accounts)) {
              total += vaultData.accounts.length;
            }
          } catch {}
        }
        return total;
      });
      console.log('[STORAGE] Restored IndexedDB count: ' + afterCount);
      expect(afterCount).toBe(500);

      const memoryCount = await newPage.evaluate(function() {
        return window.__KIYO_DEBUG__?.getAccountStore?.()?.accountsCount || 0;
      });
      console.log('[STORAGE] Restored memory count: ' + memoryCount);
      expect(memoryCount).toBe(500);

    } finally {
      await context.close();
    }
  });
});