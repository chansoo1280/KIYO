import { FieldEditor } from "./FieldEditor";
import type { AccountField } from "@/models/account";
import { Plus } from "lucide-react";

interface AccountFieldsSectionProps {
  fields: AccountField[];
  showErrors: boolean;
  onUpdateField: (id: string, patch: Partial<AccountField>) => void;
  onAddField: () => void;
  onRemoveField: (id: string) => void;
  onOpenPasswordGenerator: (fieldId: string) => void;
  onMoveField: (id: string, delta: -1 | 1) => void;
  onDropField: (id: string, targetId: string) => void;
  moveAnnouncement: string;
}

export function AccountFieldsSection({
  fields,
  showErrors,
  onUpdateField,
  onAddField,
  onRemoveField,
  onOpenPasswordGenerator,
  onMoveField,
  onDropField,
  moveAnnouncement,
}: AccountFieldsSectionProps) {
  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-[var(--color-text)]">계정 입력 항목</p>
        <button
          type="button"
          onClick={onAddField}
          aria-label="항목 추가"
          className="flex size-[44px] items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
        >
          <span className="flex size-[32px] items-center justify-center rounded-lg bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
            <Plus size={18} aria-hidden="true" />
          </span>
        </button>
      </div>

      <div className="space-y-2" data-testid="account-field-editor-list">
        {fields.map((field, index) => (
          <FieldEditor
            key={field.id}
            testId="account-field-editor"
            field={field}
            canMoveUp={index > 0}
            canMoveDown={index < fields.length - 1}
            onMove={onMoveField}
            onDropAt={onDropField}
            showErrors={showErrors}
            onUpdate={onUpdateField}
            onRemove={onRemoveField}
            onGeneratePassword={onOpenPasswordGenerator}
          />
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{moveAnnouncement}</p>
    </>
  );
}