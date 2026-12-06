import { type Page, type Locator, expect } from '@playwright/test';
import { createVault } from '../utils/vault-creation';
import { openSettingsSection, type SettingsSectionName } from '../utils/settings-helpers';

export class HomePage {
  readonly page: Page;
  readonly createFileLink: Locator;
  readonly openFileButton: Locator;
  readonly fileList: Locator;

  constructor(page: Page) {
    this.page = page;
    this.createFileLink = page.getByTestId('create-vault-link');
    this.openFileButton = page.getByRole('button', { name: '파일 선택' });
    this.fileList = page.getByTestId('file-list');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
    await this.page.waitForLoadState('networkidle');
  }

  async createFile(fileName: string, encrypted: boolean = true, pin?: string): Promise<void> {
    await createVault(this.page, {
      fileName,
      encrypted,
      pin,
    });
  }
}

export class AccountListPage {
  readonly page: Page;
  readonly addAccountButton: Locator;
  readonly searchButton: Locator;
  readonly searchInput: Locator;
  readonly sortButton: Locator;
  readonly templatePickerDialog: Locator;
  readonly accountItems: Locator;
  readonly fileName: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addAccountButton = page.getByRole('button', { name: /Add account|계정 추가/ }).first();
    this.searchButton = page.getByRole('button', { name: /Search|검색/ });
    this.searchInput = page.locator('input[placeholder="제목이나 이메일로 검색..."]');
    this.sortButton = page.getByRole('button', { name: /Sort|정렬/ });
    this.templatePickerDialog = page.getByRole('dialog').filter({ hasText: '템플릿 선택' });
    this.accountItems = page.locator('article[role="button"]');
    this.fileName = page.locator('p.text-sm.text-\\[var\\(--color-text\\)\\]').first();
  }

  async goto(): Promise<void> {
    if (this.page.url().includes('/accounts')) {
      return;
    }
    const listTab = this.page.locator('button[aria-label="List"], button:has-text("📋")').first();
    if (await listTab.count() > 0 && await listTab.isVisible()) {
      await listTab.click();
      await Promise.race([
        this.page.waitForURL('**/auth', { timeout: 10000 }),
        this.page.waitForURL('**/accounts', { timeout: 10000 })
      ]);
      if (this.page.url().includes('/auth')) {
        await this.page.fill('input[type="password"]', '1234');
        await this.page.getByRole('button', { name: '확인' }).click();
        await this.page.waitForURL('**/accounts', { timeout: 10000 });
      }
      await this.page.waitForLoadState('networkidle');
      await this.addAccountButton.waitFor({ state: 'visible', timeout: 10000 });
      return;
    }
    throw new Error('BottomTabs를 찾을 수 없습니다. client-side navigation 필요.');
  }

  async addAccount(): Promise<void> {
    if (!this.page.url().includes('/accounts')) {
      await this.goto();
    }
    await this.addAccountButton.click();
    await expect(this.templatePickerDialog).toBeVisible({ timeout: 5000 });
  }

  async selectTemplate(templateName: string): Promise<void> {
    await this.templatePickerDialog.getByRole('button', { name: templateName }).click();
    await this.page.waitForURL('**/accounts/new**', { timeout: 10000 });
    await this.page.waitForLoadState('networkidle');
    await this.page.waitForSelector('input[placeholder="항목 이름"]', { timeout: 15000 });
  }

  async search(query: string): Promise<void> {
    await this.searchButton.click();
    await expect(this.searchInput).toBeVisible();
    await this.searchInput.fill(query);
  }

  async clearSearch(): Promise<void> {
    await this.searchInput.clear();
  }

  async clickAccount(name: string): Promise<void> {
    await this.accountItems.filter({ hasText: name }).first().getByText(name, { exact: true }).click();
    await this.page.waitForURL(/\/accounts\/\d+$/, { timeout: 5000 });
    await this.page.waitForLoadState('networkidle');
  }

  async getAccountNames(): Promise<string[]> {
    const accounts = await this.accountItems.all();
    const names: string[] = [];
    for (const account of accounts) {
      // eslint-disable-next-line no-restricted-syntax -- 계정 카드 제목에 testid가 아직 없어 클래스 셀렉터를 쓴다
      const title = await account.locator('p.truncate.text-sm.font-semibold').textContent();
      if (title) names.push(title.trim());
    }
    return names;
  }

  async expectAccountCount(count: number): Promise<void> {
    await expect(this.accountItems).toHaveCount(count);
  }

  async clickSettings(): Promise<void> {
    const settingsTab = this.page.locator('button[aria-label="Settings"]').first();
    await settingsTab.waitFor({ state: 'visible', timeout: 10000 });
    await settingsTab.click();
    await this.page.waitForLoadState('networkidle');
  }

  async openSettingsSection(name: SettingsSectionName): Promise<void> {
    await openSettingsSection(this.page, name);
  }
}
