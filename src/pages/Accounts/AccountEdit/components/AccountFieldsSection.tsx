import { FieldEditor } from "./FieldEditor";
import type { AccountField } from "@/models/account";
import Button from "@/components/Button";
import { Plus } from "lucide-react";

interface AccountFieldsSectionProps {
  fields: AccountField[];
  showErrors: boolean;
  onUpdateField: (id: string, patch: Partial<AccountField>) => void;
  onAddField: () => void;
  onRemoveField: (id: string) => void;
  onOpenPasswordGenerator: (fieldId: string) => void;
}

export function AccountFieldsSection({
  fields,
  showErrors,
  onUpdateField,
  onAddField,
  onRemoveField,
  onOpenPasswordGenerator,
}: AccountFieldsSectionProps) {
  return (
    <>
      <div className="mt-6 flex items-center justify-between">
        <p className="text-sm font-semibold text-[var(--color-text)]">항목</p>
        <Button
          variant="secondary"
          size="sm"
          onClick={onAddField}
          label={<Plus className="h-5 w-5" />}
          aria-label="항목 추가"
        />
      </div>

      <div className="mt-3 space-y-3" data-testid="account-field-editor-list">
        {fields.map((field) => (
          <FieldEditor
            key={field.id}
            testId="account-field-editor"
            field={field}
            showErrors={showErrors}
            onUpdate={onUpdateField}
            onRemove={onRemoveField}
            onGeneratePassword={onOpenPasswordGenerator}
          />
        ))}
      </div>
    </>
  );
}