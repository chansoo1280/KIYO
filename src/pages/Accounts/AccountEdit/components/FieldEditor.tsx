import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Check, GripVertical, Pencil, Trash2, X } from "lucide-react";
import { PasswordField } from "@/components/PasswordField";
import type { AccountField, FieldType } from "@/models/account";
import { getFieldTypeLabel, getFieldTypePlaceholder, getSelectableFieldTypeOptions, valueFitsFieldType } from "@/models/fieldTypes";
import { Input } from "@/components/inputs";
import { fieldLabelInputId, hasUnnamedValue } from "../fieldLabel";

interface FieldEditorProps {
  field: AccountField;
  showErrors?: boolean;
  onUpdate: (id: string, patch: Partial<AccountField>) => void;
  onRemove: (id: string) => void;
  onGeneratePassword?: (fieldId: string) => void;
  testId?: string;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMove?: (id: string, delta: -1 | 1) => void;
  onDropAt?: (id: string, targetId: string) => void;
}

export function FieldEditor({
  field,
  showErrors = false,
  onUpdate,
  onRemove,
  onGeneratePassword,
  testId,
  canMoveUp = false,
  canMoveDown = false,
  onMove,
  onDropAt,
}: FieldEditorProps) {
  const [setAsideValue, setSetAsideValue] = useState("");

  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(field.label);
  const [draftType, setDraftType] = useState(field.type);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const previousPointer = useRef<number | null>(null);

  const startEditing = () => {
    setDraftLabel(field.label);
    setDraftType(field.type);
    setEditing(true);
  };
  const finishEditing = () => {
    const value = field.value || setAsideValue;
    const fits = valueFitsFieldType(draftType, value, field.options);
    if (draftType !== field.type) {
      setSetAsideValue(fits ? "" : value);
      onUpdate(field.id, { label: draftLabel, type: draftType, value: fits ? value : "" });
    } else {
      onUpdate(field.id, { label: draftLabel });
    }
    setEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus());
  };
  const cancelEditing = () => {
    setDraftLabel(field.label);
    setDraftType(field.type);
    setEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus());
  };
  const fieldName = field.label.trim() || "이름 없는 항목";
  const valueLabel = `${fieldName} 내용`;

  const labelInputId = fieldLabelInputId(field.id);
  const labelErrorId = `${labelInputId}-error`;
  const isNameMissing = showErrors && hasUnnamedValue(field);
  const showMetadata = editing || isNameMissing;
  useEffect(() => {
    if (showMetadata) document.getElementById(labelInputId)?.focus();
  }, [showMetadata, labelInputId]);

  const fieldButtonClass = "flex size-[40px] shrink-0 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:bg-[var(--color-border)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] disabled:opacity-30";

  const renderFieldInput = () => {
    switch (field.type) {
      case "textarea":
        return (
          <Input
            as="textarea"
            value={field.value}
            onChange={(e) => onUpdate(field.id, { value: e.target.value })}
            placeholder={getFieldTypePlaceholder(field.type)}
            className="min-w-0 min-h-[60px] resize-none md:resize-y"
            rows={2}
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
            className="min-w-0 min-h-[44px]"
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
            className="min-w-0 min-h-[44px]"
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
            className="min-w-0 min-h-[44px]"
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
            className="min-w-0 min-h-[44px]"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );

      case "select": {
        const options = field.options || [];
        const hasOrphanValue = field.value !== "" && !options.includes(field.value);
        return (
          <div className="min-w-0 min-h-[44px]">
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
            className="min-w-0 min-h-[44px]"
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
            className="min-w-0 min-h-[44px]"
            data-field-value="true"
            aria-label={valueLabel}
          />
        );
    }
  };

  return (
    <div data-testid={testId} data-account-field-id={field.id} data-field-label={field.label} className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-2 gap-y-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-code-bg)] p-2">
      <button
        type="button"
        aria-label={`${fieldName} 순서 드래그`}
        className={`${fieldButtonClass} touch-none cursor-grab active:cursor-grabbing`}
        onPointerDown={(event) => {
          previousPointer.current = event.pointerId;
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerUp={(event) => {
          if (previousPointer.current !== event.pointerId) return;
          previousPointer.current = null;
          const target = document.elementFromPoint?.(event.clientX, event.clientY)?.closest<HTMLElement>("[data-account-field-id]");
          if (target?.dataset.accountFieldId) onDropAt?.(field.id, target.dataset.accountFieldId);
        }}
        onPointerCancel={() => { previousPointer.current = null; }}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" && canMoveUp) { event.preventDefault(); onMove?.(field.id, -1); }
          if (event.key === "ArrowDown" && canMoveDown) { event.preventDefault(); onMove?.(field.id, 1); }
        }}
      >
        <GripVertical size={17} aria-hidden="true" />
      </button>

      <div className="min-w-0 flex flex-wrap items-center gap-1">
        {showMetadata ? (
          <>
            <Input id={labelInputId} variant={isNameMissing && !draftLabel.trim() ? "error" : "default"} errorId={labelErrorId}
              size="sm" value={draftLabel} onChange={(e) => setDraftLabel(e.target.value)} placeholder="항목 이름"
              aria-label="항목 이름" className="min-w-[112px] flex-1 min-h-[44px]"
              data-metadata-dirty={draftLabel !== field.label || draftType !== field.type ? "true" : undefined}
            />
            <Input as="select" size="sm" value={draftType} onChange={(e) => setDraftType(e.target.value as FieldType)}
              width="88px" aria-label={`${fieldName} 종류`} className="min-h-[44px] !pl-2 !pr-6">
              {getSelectableFieldTypeOptions(field.type).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Input>
            <div className="ml-auto flex shrink-0 items-center">
              <button type="button" className={fieldButtonClass} aria-label="항목 변경 완료" onClick={finishEditing}><Check size={16} className="text-[var(--color-accent-second)]" aria-hidden="true" /></button>
              <button type="button" className={fieldButtonClass} aria-label="항목 변경 취소" onClick={cancelEditing}><X size={16} className="text-[var(--color-error)]" aria-hidden="true" /></button>
            </div>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-sm font-semibold leading-snug text-[var(--color-text-h)] break-words">{fieldName}</p>
              <p className="text-xs text-[var(--color-text-muted)]">{getFieldTypeLabel(field.type)}</p>
            </div>
            <button type="button" ref={editButtonRef} className={fieldButtonClass} onClick={startEditing} aria-label={`${fieldName} 항목 수정`}><Pencil size={16} aria-hidden="true" /></button>
            <button type="button" className={`${fieldButtonClass} !text-[var(--color-error)]`} onClick={() => onRemove(field.id)} aria-label="필드 삭제"><Trash2 size={16} aria-hidden="true" /></button>
          </>
        )}
      </div>

      {isNameMissing && <div className="col-start-2"><p id={labelErrorId} role="alert" className="text-left text-xs text-[var(--color-error)]">항목 이름을 입력해 주세요. 필요 없는 항목이면 삭제해 주세요.</p><button type="button" className="text-xs text-[var(--color-error)] underline" aria-label="필드 삭제" onClick={() => onRemove(field.id)}>필드 삭제</button></div>}
      <div className="col-start-1 flex h-[44px] w-[40px] flex-col self-start">
        <button type="button" className="flex h-1/2 items-center justify-center rounded-sm text-[var(--color-text-muted)] hover:bg-[var(--color-border)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]" disabled={!canMoveUp} onClick={() => onMove?.(field.id, -1)} aria-label={`${fieldName} 위로 이동`}><ChevronUp size={14} aria-hidden="true" /></button>
        <button type="button" className="flex h-1/2 items-center justify-center rounded-sm text-[var(--color-text-muted)] hover:bg-[var(--color-border)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]" disabled={!canMoveDown} onClick={() => onMove?.(field.id, 1)} aria-label={`${fieldName} 아래로 이동`}><ChevronDown size={14} aria-hidden="true" /></button>
      </div>
      <div className="col-start-2 min-w-0 [&>div]:!mt-0 [&_input]:min-h-[44px] [&_select]:min-h-[44px]">{renderFieldInput()}</div>
      {setAsideValue && !field.value && (
        <p role="status" className="col-start-2 text-left text-xs text-[var(--color-text-muted)]">
          이 종류에는 넣을 수 없는 값이라 비웠어요. 종류를 되돌리면 이전 값이 다시 나와요.
        </p>
      )}
    </div>
  );
}