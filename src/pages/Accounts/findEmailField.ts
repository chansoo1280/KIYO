const EMAIL_FIELD_LABELS = ["email", "이메일", "아이디/이메일"];

export function findEmailField<T extends { label: string }>(fields: T[]): T | undefined {
  return fields.find((field) => EMAIL_FIELD_LABELS.includes(field.label.toLowerCase()));
}
