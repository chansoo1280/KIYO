import { test as base } from '@playwright/test';

export const test = base.extend<{ page: import('@playwright/test').Page }>({
  page: async ({ page }, next) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('kiyo_onboarding')) localStorage.setItem('kiyo_onboarding', 'done');
    });
    await next(page);
  },
});
