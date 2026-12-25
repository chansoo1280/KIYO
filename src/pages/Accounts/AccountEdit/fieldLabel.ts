import type { AccountField } from "@/models/account";

export const fieldLabelInputId = (fieldId: string): string => `account-field-label-${fieldId}`;

export const hasUnnamedValue = (field: Pick<AccountField, "label" | "value">): boolean =>
  !field.label.trim() && !!field.value;
