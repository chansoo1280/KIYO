import type { FieldType } from "@/models/fieldTypes";

export interface Template {
  id: string;
  name: string;
  description?: string;
  icon: string;
  sortOrder: number;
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

export const DEFAULT_TEMPLATE_FIELDS: TemplateField[] = [
  { label: "아이디/이메일", type: "email", defaultValue: "" },
  { label: "비밀번호", type: "password", defaultValue: "" },
  { label: "메모", type: "textarea", defaultValue: "" },
];