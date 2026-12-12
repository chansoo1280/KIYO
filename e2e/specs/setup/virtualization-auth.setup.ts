import { test } from '@playwright/test';
import { seedTestAccountsViaIndexedDB } from '../../utils/test-data-seed-indexeddb';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCOUNT_COUNT = 500;
const STORAGE_STATE = path.join(__dirname, '../../.auth/virtualization-auth.json');

// Ensure auth directory exists
const authDir = path.dirname(STORAGE_STATE);
if (!fs.existsSync(authDir)) {
  fs.mkdirSync(authDir, { recursive: true });
}

test('setup virtualization auth', async ({ browser }) => {
  const page = await browser.newPage();
  await seedTestAccountsViaIndexedDB(page, { accountCount: ACCOUNT_COUNT });
  
  // Save storage state with IndexedDB for reuse in tests
  await page.context().storageState({ 
    path: STORAGE_STATE,
    indexedDB: true,
  });
  console.log('Storage state saved for test reuse (with IndexedDB)');
  await page.close();
});