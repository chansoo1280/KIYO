import { useState } from "react";
import type { TemplateField } from "@/models/template";
import type { FieldType } from "@/models/fieldTypes";
import { getSelectableFieldTypeOptions } from "@/models/fieldTypes";
import { Input } from "@/components/inputs";
import { FieldCard } from "@/components/FieldCard";
import { ChevronUp, ChevronDown, Trash2 } from "lucide-react";

interface TemplateFieldEditorProps {
  field: TemplateField;
  index: number;
  onChange: (index: number, patch: Partial<TemplateField>) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onDelete: (index: number) => void;
  allLabels: string[];
  testId?: string;
}

export const TemplateFieldEditor = ({
  field,
  index,
  onChange,
  onMoveUp,
  onMoveDown,
  onDelete,
  allLabels,
  testId,
}: TemplateFieldEditorProps) => {
  const [optionsText, setOptionsText] = useState(field.options?.join("\n") || "");
  const [showOptions, setShowOptions] = useState(field.type === "select");

  const handleTypeChange = (newType: FieldType) => {
    onChange(index, { type: newType });
    setShowOptions(newType === "select");
  };

  const handleOptionsChange = (text: string) => {
    setOptionsText(text);
    const options = text.split("\n").map((s) => s.trim()).filter(Boolean);
    const keepDefault = !field.defaultValue || options.includes(field.defaultValue);
    onChange(index, keepDefault ? { options } : { options, defaultValue: "" });
  };

  const fieldName = field.label.trim() || "이름 없는 항목";
  const isDuplicateLabel = allLabels.filter((l) => l === field.label).length > 1;

  return (
    <FieldCard density="comfy" testId={testId}>
      <div className="mb-3 grid grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-2">
        <div className="flex h-[44px] w-[40px] flex-col">
          <button
            type="button"
            onClick={() => onMoveUp(index)}
            disabled={index === 0}
            className="flex h-1/2 items-center justify-center rounded-sm text-[var(--color-text)] hover:bg-[var(--color-border)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="위로 이동"
          >
            <ChevronUp size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onMoveDown(index)}
            disabled={index >= allLabels.length - 1}
            className="flex h-1/2 items-center justify-center rounded-sm text-[var(--color-text)] hover:bg-[var(--color-border)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="아래로 이동"
          >
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </div>
        <Input
          value={field.label}
          onChange={(e) => onChange(index, { label: e.target.value })}
          placeholder="항목 이름"
          aria-label="항목 이름"
          className="min-w-0 min-h-[44px]"
          variant={isDuplicateLabel ? "error" : "default"}
          errorId={isDuplicateLabel ? `field-${index}-label-error` : undefined}
        />
        <button
          type="button"
          onClick={() => onDelete(index)}
          disabled={allLabels.length <= 1}
          className="grid size-[40px] place-items-center rounded-md text-[var(--color-error)] hover:bg-[var(--color-error-bg)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
          aria-label="필드 삭제"
        >
          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col">
          <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
            타입
          </label>
          <Input
            as="select"
            value={field.type}
            onChange={(e) => handleTypeChange(e.target.value as FieldType)}
            aria-label={`${fieldName} 타입`}
          >
            {getSelectableFieldTypeOptions(field.type).map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Input>
        </div>

        <div className="flex min-w-0 flex-col">
          <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
            기본값
          </label>
          {field.type === "select" ? (
            <Input
              as="select"
              value={field.defaultValue || ""}
              onChange={(e) => onChange(index, { defaultValue: e.target.value })}
              aria-label={`${fieldName} 기본값`}
            >
              <option value="">기본값 없음</option>
              {field.defaultValue && !(field.options || []).includes(field.defaultValue) && (
                <option value={field.defaultValue}>{field.defaultValue}</option>
              )}
              {(field.options || []).map((opt, optIndex) => (
                <option key={optIndex} value={opt}>
                  {opt}
                </option>
              ))}
            </Input>
          ) : field.type === "date" ? (
            <Input
              type="date"
              value={field.defaultValue || ""}
              onChange={(e) => onChange(index, { defaultValue: e.target.value })}
              aria-label={`${fieldName} 기본값`}
            />
          ) : field.type === "textarea" ? (
            <Input
              as="textarea"
              value={field.defaultValue || ""}
              onChange={(e) => onChange(index, { defaultValue: e.target.value })}
              placeholder="내용을 입력하세요"
              aria-label={`${fieldName} 기본값`}
              rows={3}
              className="resize-none"
            />
          ) : (
            <Input
              value={field.defaultValue || ""}
              onChange={(e) => onChange(index, { defaultValue: e.target.value })}
              placeholder="기본값 (선택)"
              aria-label={`${fieldName} 기본값`}
            />
          )}
        </div>

        {showOptions && (
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[var(--color-text-muted)]">
                선택 옵션 (줄별로 입력)
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowOptions(false);
                  onChange(index, { options: [], defaultValue: "" });
                }}
                className="min-h-[44px] text-xs text-[var(--color-text)] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
              >
                옵션 제거
              </button>
            </div>
            <Input
              as="textarea"
              value={optionsText}
              onChange={(e) => handleOptionsChange(e.target.value)}
              rows={3}
              placeholder="옵션1\n옵션2\n옵션3"
              aria-label={`${fieldName} 선택 옵션`}
              className="resize-none"
            />
          </div>
        )}

        {isDuplicateLabel && (
          <p id={`field-${index}-label-error`} className="text-xs text-[var(--color-error)]">중복된 항목 이름입니다</p>
        )}
      </div>
    </FieldCard>
  );
};