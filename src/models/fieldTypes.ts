export type FieldType =
  | "text"
  | "password"
  | "secret"
  | "email"
  | "url"
  | "number"
  | "textarea"
  | "totp"
  | "select"
  | "date";

export interface FieldTypeOption {
  value: FieldType;
  label: string;
  icon: string;
  placeholder: string;
}

export const FIELD_TYPE_OPTIONS: FieldTypeOption[] = [
  { value: "text", label: "텍스트", icon: "📝", placeholder: "입력하십시오" },
  { value: "password", label: "비밀번호", icon: "🔒", placeholder: "비밀번호" },
  { value: "secret", label: "숨김 텍스트", icon: "🙈", placeholder: "가려서 저장할 값" },
  { value: "email", label: "이메일", icon: "📧", placeholder: "이메일 주소" },
  { value: "url", label: "URL", icon: "🔗", placeholder: "https://example.com" },
  { value: "number", label: "숫자", icon: "🔢", placeholder: "숫자" },
  { value: "textarea", label: "긴 텍스트", icon: "📄", placeholder: "내용을 입력하십시오" },
  { value: "totp", label: "TOTP (2FA)", icon: "🔐", placeholder: "TOTP 시크릿 키" },
  { value: "select", label: "선택", icon: "📋", placeholder: "선택하십시오" },
  { value: "date", label: "날짜", icon: "📅", placeholder: "날짜 선택" },
];

const HIDDEN_FROM_PICKER: FieldType[] = ["totp"];

export function getSelectableFieldTypeOptions(current?: FieldType): FieldTypeOption[] {
  return FIELD_TYPE_OPTIONS.filter(
    (opt) => !HIDDEN_FROM_PICKER.includes(opt.value) || opt.value === current,
  );
}

export function getFieldTypeOption(type: FieldType): FieldTypeOption {
  return FIELD_TYPE_OPTIONS.find((opt) => opt.value === type) ?? FIELD_TYPE_OPTIONS[0];
}

export function getFieldTypeLabel(type: FieldType): string {
  return getFieldTypeOption(type).label;
}

export function getFieldTypeIcon(type: FieldType): string {
  return getFieldTypeOption(type).icon;
}

export function getFieldTypePlaceholder(type: FieldType): string {
  return getFieldTypeOption(type).placeholder;
}

const VALUE_PATTERNS: Partial<Record<FieldType, RegExp>> = {
  number: /^-?\d+(\.\d+)?$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  totp: /^\d{1,6}$/,
};

export function valueFitsFieldType(type: FieldType, value: string, options: string[] = []): boolean {
  if (value === "" || type === "textarea") return true;
  if (type === "select") return options.includes(value);
  return VALUE_PATTERNS[type]?.test(value) ?? !value.includes("\n");
}
