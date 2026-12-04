import type { Template, TemplateField } from "@/models/template";
import { BUILTIN_TEMPLATES } from "@/constants/builtinTemplates";

export const createTestTemplateField = (
  overrides: Partial<TemplateField> = {},
): TemplateField => ({
  label: "Field",
  type: "text",
  defaultValue: "",
  options: [],
  ...overrides,
});

export const createTestTemplate = (
  overrides: Partial<Template> = {},
): Template => ({
  id: "1",
  name: "Test Template",
  description: "",
  icon: "📋",
  sortOrder: 0,
  fields: [
    createTestTemplateField({
      label: "Username",
      type: "text",
      defaultValue: "",
      options: [],
    }),
    createTestTemplateField({
      label: "Password",
      type: "password",
      defaultValue: "",
      options: [],
    }),
  ],
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

export const createTestTemplates = (count = 1): Template[] => {
  return Array.from({ length: count }, (_, index) =>
    createTestTemplate({
      id: `${index + 1}`,
      name: `Test Template ${index + 1}`,
    }),
  );
};

export const createComplexTestTemplate = (
  overrides: Partial<Template> = {},
): Template => ({
  id: "1",
  name: "Complex Template",
  description: "",
  icon: "📋",
  sortOrder: 0,
  fields: [
    createTestTemplateField({
      label: "Text",
      type: "text",
      defaultValue: "",
      options: [],
    }),

    createTestTemplateField({
      label: "Password",
      type: "password",
      defaultValue: "",
      options: [],
    }),

    createTestTemplateField({
      label: "Email",
      type: "email",
      defaultValue: "",
      options: [],
    }),

    createTestTemplateField({
      label: "Number",
      type: "number",
      defaultValue: "",
      options: [],
    }),

    createTestTemplateField({
      label: "URL",
      type: "url",
      defaultValue: "",
      options: [],
    }),

    createTestTemplateField({
      label: "OTP",
      type: "totp",
      defaultValue: "",
      options: [],
    }),

    createTestTemplateField({
      label: "Unicode",
      type: "text",
      defaultValue: "",
      options: [],
    }),
  ],
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

export const getBuiltinTemplates = (timestamp = Date.now()): Template[] => {
  return BUILTIN_TEMPLATES.map((t, i) => ({
    ...t,
    id: `builtin-${i}`,
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
};