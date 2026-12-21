import { defineConfig, devices } from '@playwright/test';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_STATE = path.join(__dirname, '.auth/virtualization-auth.json');

export default defineConfig({
  testDir: '.',
  testMatch: /specs\/virtualization\/(?!seed-verification).*\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 180000,
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'setup-virtualization-auth',
      testMatch: /specs\/setup\/.*\.setup\.ts/,
      teardown: 'cleanup-virtualization-auth',
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: STORAGE_STATE,
      },
      dependencies: ['setup-virtualization-auth'],
    },
    {
      name: 'cleanup-virtualization-auth',
      testMatch: /specs\/setup\/.*\.teardown\.ts/,
    },
  ],
  webServer: {
    command: 'cross-env VITE_E2E=true npm run dev',
    cwd: path.join(__dirname, '..'),
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120000,
  },
});
