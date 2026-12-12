import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    storageState: undefined,
  },
  projects: [
    {
      name: 'chromium',
      testMatch: /specs\/functional\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Validates the seeding infrastructure itself, so it must start from an empty DB.
      name: 'seed-verification',
      testMatch: /specs\/virtualization\/seed-verification\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: undefined },
    },
  ],
  webServer: {
    command: 'cross-env VITE_E2E=true npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: false,
    timeout: 120000,
  },
});