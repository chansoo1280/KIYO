import type { FieldType } from "@/models/fieldTypes";

export interface Template {
  id: string;
  name: string;
  description?: string;
  icon: string;
  sortOrder: number;
  autofillEnabled?: boolean;
  fields: TemplateField[];
  createdAt: number;
  updatedAt: number;
}

export interface TemplateField {
  id?: string;
  label: string;
  type: FieldType;
  defaultValue?: string;
  options?: string[];
  order?: number;
}

export const BLANK_TEMPLATE_FIELDS: TemplateField[] = [
  { label: "내용", type: "textarea", defaultValue: "" },
];
