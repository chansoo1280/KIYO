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

export interface AccountPasskey {
  id: string;
  rpId: string;
  rpName: string;
  userHandle: string;
  userName: string;
  privateKey: string;
  createdAt: number;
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
  passkeys?: AccountPasskey[];
}

export const isAutofillEnabled = (x: { autofillEnabled?: boolean }): boolean =>
  x.autofillEnabled !== false;

export const toStoredAutofillEnabled = (enabled: boolean): false | undefined =>
  enabled ? undefined : false;

export type FontSize = "small" | "medium" | "large";