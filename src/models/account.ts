import type { FieldType } from "@/models/fieldTypes";

export type { FieldType } from "@/models/fieldTypes";

export interface AccountField {
  id: string;
  accountId?: number;
  label: string;
  type: FieldType;
  value: string;
  order: number;
  options?: string[];
}

export interface Account {
  id: number;
  templateId: string;
  title: string;
  description?: string;
  tags: string[];
  favorite: boolean;
  fields: AccountField[];
  createdAt: number;
  updatedAt: number;
  websiteUrl?: string;
  domain?: string;
  packageName?: string;
  packageNames?: string[];
  autofillEnabled?: boolean;
  iconId?: string;
}

export const isAutofillEnabled = (x: { autofillEnabled?: boolean }): boolean =>
  x.autofillEnabled !== false;

export const toStoredAutofillEnabled = (enabled: boolean): false | undefined =>
  enabled ? undefined : false;

export const selectAutofillSyncAccounts = (accounts: Account[]): Account[] =>
  accounts.filter(isAutofillEnabled);

export type FontSize = "small" | "medium" | "large";