import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Ref } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { PasswordField } from "@/components/PasswordField";
import type { AccountField, FieldType } from "@/models/account";
import { getFieldTypeLabel, getFieldTypePlaceholder, getSelectableFieldTypeOptions, valueFitsFieldType } from "@/models/fieldTypes";
import { Input } from "@/components/inputs";
import { SortableFieldCard } from "@/components/sortableFields/SortableFieldCard";
import { fieldButtonClass } from "@/components/sortableFields/fieldButtonClass";
import { fieldLabelInputId, hasUnnamedValue } from "../fieldLabel";

export interface FieldMetadataIssue {
  id: string;
  kind: "name" | "type";
  message: string;
}

export interface FieldMetadataSnapshot {
  field: AccountField;
  issue?: FieldMetadataIssue;
  discardsValue: boolean;
}

export interface FieldEditorMetadataHandle {
  snapshot: () => FieldMetadataSnapshot;
}

export interface FieldEditorProps {
  field: AccountField;
  showErrors?: boolean;
  onUpdate: (id: string, patch: Partial<AccountField>) => void;
  onRemove: (id: string) => void;
  onGeneratePassword?: (fieldId: string) => void;
  testId?: string;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMove?: (id: string, delta: -1 | 1) => void;
  slotRef?: Ref<HTMLDivElement>;
  cardRef?: Ref<HTMLDivElement>;
  handleRef?: (element: HTMLButtonElement | null) => void;
  dragging?: boolean;
  autoEdit?: boolean;
  metadataIssue?: FieldMetadataIssue | null;
  metadataRef?: Ref<FieldEditorMetadataHandle>;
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
  slotRef,
  cardRef,
  handleRef,
  dragging = false,
  autoEdit = false,
  metadataIssue,
  metadataRef,
}: FieldEditorProps) {
  const [setAsideValue, setSetAsideValue] = useState("");

  const [editing, setEditing] = useState(autoEdit);
  const [draftLabel, setDraftLabel] = useState(field.label);
  const [draftType, setDraftType] = useState(field.type);
  const [localIssue, setLocalIssue] = useState<FieldMetadataIssue | null>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);

  const startEditing = () => {
    setLocalIssue(null);
    setDraftLabel(field.label);
    setDraftType(field.type);
    setEditing(true);
  };
  const finishEditing = () => {
    const value = field.value || setAsideValue;
    if (!draftLabel.trim() && (field.label.trim() || value)) {
      setLocalIssue({ id: field.id, kind: "name", message: "항목 이름을 입력해 주십시오. 필요 없는 항목이면 삭제해 주십시오." });
      document.getElementById(labelInputId)?.focus();
      return;
    }
    if (!getSelectableFieldTypeOptions(field.type).some((option) => option.value === draftType)) {
      setLocalIssue({ id: field.id, kind: "type", message: "사용할 수 있는 항목 종류를 선택해 주십시오." });
      document.getElementById(`${labelInputId}-type`)?.focus();
      return;
    }
    setLocalIssue(null);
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
    setLocalIssue(null);
    setDraftLabel(field.label);
    setDraftType(field.type);
    setEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus());
  };
  const fieldName = field.label.trim() || "이름 없는 항목";
  const valueLabel = `${fieldName} 내용`;

  const labelInputId = fieldLabelInputId(field.id);
  const labelErrorId = `${labelInputId}-error`;
  const activeIssue = localIssue ?? metadataIssue;
  const isNameMissing = Boolean(activeIssue?.kind === "name" && !draftLabel.trim()) || (showErrors && hasUnnamedValue(field));
  const showMetadata = editing || isNameMissing;
  useEffect(() => {
    if (showMetadata) document.getElementById(labelInputId)?.focus();
  }, [showMetadata, labelInputId]);

  useImperativeHandle(metadataRef, () => ({
    snapshot: () => {
      const name = showMetadata ? draftLabel : field.label;
      const type = showMetadata ? draftType : field.type;
      const originalValue = field.value || setAsideValue;
      const nextValue = type === field.type ? field.value : valueFitsFieldType(type, originalValue, field.options) ? originalValue : "";
      let issue: FieldMetadataIssue | undefined;
      if (!name.trim() && (field.label.trim() || originalValue)) {
        issue = { id: field.id, kind: "name", message: "항목 이름을 입력해 주십시오. 필요 없는 항목이면 삭제해 주십시오." };
      } else if (!getSelectableFieldTypeOptions(field.type).some((option) => option.value === type)) {
        issue = { id: field.id, kind: "type", message: "사용할 수 있는 항목 종류를 선택해 주십시오." };
      }
      return { field: { ...field, label: name, type, value: nextValue }, issue, discardsValue: Boolean(originalValue && !nextValue) };
    },
  }), [showMetadata, draftLabel, draftType, field, setAsideValue]);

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
    <SortableFieldCard
      fieldId={field.id}
      fieldName={fieldName}
      fieldLabel={field.label}
      testId={testId}
      slotRef={slotRef}
      cardRef={cardRef}
      handleRef={handleRef}
      dragging={dragging}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
      onMove={(delta) => onMove?.(field.id, delta)}
      header={
        showMetadata ? (
          <>
            <Input id={labelInputId} variant={isNameMissing && !draftLabel.trim() ? "error" : "default"} errorId={labelErrorId}
              size="sm" value={draftLabel} onChange={(e) => { setDraftLabel(e.target.value); setLocalIssue(null); }} placeholder="항목 이름"
              aria-label="항목 이름" className="min-w-[112px] flex-1 min-h-[44px]"
            />
            <Input as="select" size="sm" value={draftType} onChange={(e) => { setDraftType(e.target.value as FieldType); setLocalIssue(null); }}
              id={`${labelInputId}-type`} width="88px" aria-label={`${fieldName} 종류`} className="min-h-[44px] !pl-2 !pr-6">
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
            <button type="button" ref={editButtonRef} className={`${fieldButtonClass} bg-[var(--color-utility-bg)]`} onClick={startEditing} aria-label={`${fieldName} 항목 수정`}><Pencil size={16} aria-hidden="true" /></button>
            <button type="button" className={`${fieldButtonClass} !text-[var(--color-error)]`} onClick={() => onRemove(field.id)} aria-label="필드 삭제"><Trash2 size={16} aria-hidden="true" /></button>
          </>
        )
      }
      notice={
        <>
          {activeIssue?.kind === "type" && <p role="alert" className="col-start-2 text-xs text-[var(--color-error)]">{activeIssue.message}</p>}
          {isNameMissing && <div className="col-start-2"><p id={labelErrorId} role="alert" className="text-left text-xs text-[var(--color-error)]">항목 이름을 입력해 주십시오. 필요 없는 항목이면 삭제해 주십시오.</p><button type="button" className="text-xs text-[var(--color-error)] underline" aria-label="필드 삭제" onClick={() => onRemove(field.id)}>필드 삭제</button></div>}
        </>
      }
    >
      <div className="col-start-2 min-w-0 [&>div]:!mt-0 [&_input]:min-h-[44px] [&_select]:min-h-[44px]">{renderFieldInput()}</div>
      {setAsideValue && !field.value && (
        <p role="status" className="col-start-2 text-left text-xs text-[var(--color-text-muted)]">
          이 종류에는 넣을 수 없는 값이라 비웠습니다. 종류를 되돌리면 이전 값이 다시 나옵니다.
        </p>
      )}
    </SortableFieldCard>
  );
}
