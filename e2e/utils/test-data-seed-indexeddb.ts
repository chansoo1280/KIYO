import { type Page } from '@playwright/test';

export interface SeedDataOptions {
  vaultFileName?: string;
  accountCount?: number;
}

export async function seedTestAccountsViaIndexedDB(page: Page, options: SeedDataOptions = {}): Promise<string> {
  const {
    vaultFileName = `e2e-test-${Date.now()}.json`,
    accountCount = 500,
  } = options;

  // Generate accounts data
  const accounts = Array.from({ length: accountCount }, (_, i) => ({
    id: i + 1,
    templateId: 'default',
    title: `Account ${i + 1}`,
    description: '',
    tags: ['work', 'personal'],
    favorite: i === 0,
    fields: [
      { id: `field-${i}-1`, label: '이메일', type: 'text', value: `user${i + 1}@example.com`, order: 0 },
      { id: `field-${i}-2`, label: '비밀번호', type: 'password', value: `pw${i + 1}`, order: 1 },
    ],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    websiteUrl: '',
    domain: '',
    packageName: '',
    packageNames: [],
    autofillEnabled: true,
    iconId: '',
  }));

  const vaultData = {
    version: 1,
    fileName: vaultFileName,
    updatedAt: Date.now(),
    accounts,
    templates: [],
    metadata: [{ id: 1, version: '0.4.0', createdAt: Date.now() }],
  };

  const session = {
    activeFileName: vaultFileName,
    cryptoKey: null,
    salt: null,
    initialized: true,
  };

  // First navigate to the app (root shows the vault list; /accounts may redirect)
  await page.goto('/');
  await page.waitForLoadState('networkidle');

  // Inject session and vault data via IndexedDB
  await page.evaluate(async (data) => {
    const { vaultFileName, vaultData, session } = data;
    
    // Set session in localStorage
    localStorage.setItem('kiyo-session', JSON.stringify(session));
    // Keep the non-virtualized list for the setup seed (role="button" items)
    localStorage.removeItem('virtualized_list');
    console.log('[SEED] Session set in localStorage');
    
    // Save vault to IndexedDB
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('kiyo-db');
      request.onsuccess = () => {
        const db = request.result;
        console.log('[SEED] IndexedDB opened, version:', db.version);
        const tx = db.transaction(['files'], 'readwrite');
        const store = tx.objectStore('files');
        store.put({
          id: vaultFileName,
          fileName: vaultFileName,
          fileData: JSON.stringify(vaultData),
          encrypted: false,
          salt: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        tx.oncomplete = () => {
          db.close();
          console.log('[SEED] Vault saved to IndexedDB');
          resolve('saved');
        };
        tx.onerror = () => reject(tx.error);
      };
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        console.log('[SEED] IndexedDB upgrade needed, version:', request.result.version);
      };
    });
  }, { vaultFileName, vaultData, session });

  // Wait a bit for IndexedDB to complete
  await page.waitForTimeout(1000);
  
  // Reload page to load the vault
  await page.reload({ waitUntil: 'networkidle' });
  
  // Debug: check what's on page after reload
  const pageText = await page.evaluate(() => document.body.innerText.slice(0, 200));
  console.log('[SEED] Page text after reload:', pageText);
  
  // Click on the vault file to activate it
  await page.evaluate((vaultFileName) => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const vaultButton = buttons.find(b => b.textContent.includes(vaultFileName));
    if (vaultButton) {
      vaultButton.click();
      console.log('[SEED] Clicked vault button:', vaultFileName);
    } else {
      console.log('[SEED] Vault button not found for:', vaultFileName);
    }
  }, vaultFileName);
  
  // Wait for accounts to render - may take longer for 500 accounts
  await page.waitForSelector('article[role="button"]', { timeout: 60000 });
  
  const count = await page.locator('article[role="button"]').count();
  console.log(`Seeded ${count} accounts via IndexedDB`);
  
  return vaultFileName;
}

export async function seedMinimalVault(page: Page): Promise<string> {
  return seedTestAccountsViaIndexedDB(page, { accountCount: 0, vaultFileName: `empty-test-${Date.now()}.json` });
}

export async function seedSingleAccount(page: Page): Promise<string> {
  return seedTestAccountsViaIndexedDB(page, { accountCount: 1, vaultFileName: `single-test-${Date.now()}.json` });
}