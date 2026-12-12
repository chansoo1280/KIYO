import { test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STORAGE_STATE = path.join(__dirname, '../../.auth/virtualization-auth.json');

test('cleanup virtualization auth', async () => {
  // Clean up storage state file
  if (fs.existsSync(STORAGE_STATE)) {
    fs.unlinkSync(STORAGE_STATE);
    console.log('Storage state cleaned up');
  }
});