import { useState } from "react";
import { Trash2 } from "lucide-react";
import { PasswordField } from "@/components/PasswordField";
import type { AccountField, FieldType } from "@/models/account";
import { getFieldTypePlaceholder, getSelectableFieldTypeOptions, valueFitsFieldType } from "@/models/fieldTypes";
import { Input } from "@/components/inputs";
import { fieldLabelInputId, hasUnnamedValue } from "../fieldLabel";

interface FieldEditorProps {
  field: AccountField;
  showErrors?: boolean;
  onUpdate: (id: string, patch: Partial<AccountField>) => void;
  onRemove: (id: string) => void;
  onGeneratePassword?: (fieldId: string) => void;
  testId?: string;
}

export function FieldEditor({
  field,
  showErrors = false,
  onUpdate,
  onRemove,
  onGeneratePassword,
  testId,
}: FieldEditorProps) {
  const [setAsideValue, setSetAsideValue] = useState("");

  const handleTypeChange = (newType: FieldType) => {
    const value = field.value || setAsideValue;
    const fits = valueFitsFieldType(newType, value, field.options);
    setSetAsideValue(fits ? "" : value);
    onUpdate(field.id, { type: newType, value: fits ? value : "" });
  };

  const fieldName = field.label.trim() || "이름 없는 항목";
  const valueLabel = `${fieldName} 내용`;

  const labelInputId = fieldLabelInputId(field.id);
  const labelErrorId = `${labelInputId}-error`;
  const isNameMissing = showErrors && hasUnnamedValue(field);

  const renderFieldInput = () => {
    switch (field.type) {
      case "textarea":
        return (
          <Input
            as="textarea"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            placeholder={getFieldTypePlaceholder(field.type)}
            className="mt-2"
            rows={4}
            data-field-value="true"
            aria-label={valueLabel}
          />
        );

      case "password":
        return (
          <PasswordField
            mode="edit"
            inputLabel={valueLabel}
            value={field.value}
            onChange={(v) => onUpdate(field.id, { value: v })}
            onGenerate={onGeneratePassword ? () => onGeneratePassword(field.id) : undefined}
          />
        );

      case "secret":
        return (
          <PasswordField
            mode="edit"
            inputLabel={valueLabel}
            value={field.value}
            onChange={(v) => onUpdate(field.id, { value: v })}
            valueName="값"
          />
        );

      case "email":
        return (
          <Input
            type="email"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            placeholder={getFieldTypePlaceholder(field.type)}
            className="mt-2"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );

      case "url":
        return (
          <Input
            type="url"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            placeholder={getFieldTypePlaceholder(field.type)}
            className="mt-2"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );

      case "number":
        return (
          <Input
            type="number"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            placeholder={getFieldTypePlaceholder(field.type)}
            className="mt-2"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );

      case "date":
        return (
          <Input
            type="date"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            className="mt-2"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );

      case "select": {
        const options = field.options || [];
        const hasOrphanValue = field.value !== "" && !options.includes(field.value);
        return (
          <div className="mt-2">
            <Input
              as="select"
              value={field.value}
              onChange={(e) => onUpdate(field.id, { value: e.target.value })}
              data-field-value="true"
              aria-label={valueLabel}
            >
              <option value="">선택 안 함</option>
              {hasOrphanValue && <option value={field.value}>{field.value}</option>}
              {options.map((opt, idx) => (
                <option key={idx} value={opt}>
                  {opt}
                </option>
              ))}
            </Input>
          </div>
        );
      }

      case "totp":
        return (
          <Input
            type="text"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            placeholder={getFieldTypePlaceholder(field.type)}
            className="mt-2"
            maxLength={6}
            inputMode="numeric"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );

      default:
        return (
          <Input
            type="text"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            placeholder={getFieldTypePlaceholder(field.type)}
            className="mt-2"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );
    }
  };

  return (
    <div key={field.id} data-testid={testId} className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-code-bg)] p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Input
          id={labelInputId}
          variant={isNameMissing ? "error" : "default"}
          errorId={labelErrorId}
          value={field.label}
          onChange={(e) => onUpdate(field.id, { label: e.target.value })}
          placeholder="항목 이름"
          aria-label="항목 이름"
          className="min-w-40 flex-1"
        />
        <div className="ml-auto flex items-center gap-2">
          <Input
            as="select"
            value={field.type}
            onChange={(e) => handleTypeChange(e.target.value as FieldType)}
            width="128px"
            aria-label={`${fieldName} 종류`}
          >
            {getSelectableFieldTypeOptions(field.type).map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Input>
          <button
            type="button"
            onClick={() => onRemove(field.id)}
            className="rounded-md border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--color-error)] hover:bg-[var(--color-error)]/10 dark:border-[var(--border)]/30"
            aria-label="필드 삭제"
          >
            <Trash2 size={16} strokeWidth={2} />
          </button>
        </div>
      </div>
      {isNameMissing && (
        <p id={labelErrorId} role="alert" className="mt-2 text-left text-xs text-[var(--color-error)]">
          항목 이름을 입력해 주세요. 필요 없는 항목이면 삭제해 주세요.
        </p>
      )}
      {renderFieldInput()}
      {setAsideValue && !field.value && (
        <p role="status" className="mt-2 text-left text-xs text-[var(--color-text-muted)]">
          이 종류에는 넣을 수 없는 값이라 비웠어요. 종류를 되돌리면 이전 값이 다시 나와요.
        </p>
      )}
    </div>
  );
}
