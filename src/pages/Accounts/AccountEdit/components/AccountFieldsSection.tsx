import { memo, useCallback } from "react";
import { SortableFieldList } from "@/components/sortableFields/SortableFieldList";
import { useSortableField } from "@/components/sortableFields/useSortableField";
import { FieldEditor } from "./FieldEditor";
import type { FieldEditorMetadataHandle, FieldMetadataIssue, FieldEditorProps } from "./FieldEditor";
import type { AccountField } from "@/models/account";
import { Plus } from "lucide-react";

interface AccountFieldsSectionProps {
  fields: AccountField[];
  showErrors: boolean;
  autoEditFieldId: string | null;
  metadataIssue: FieldMetadataIssue | null;
  registerMetadataEditor: (id: string, editor: FieldEditorMetadataHandle | null) => void;
  onUpdateField: (id: string, patch: Partial<AccountField>) => void;
  onAddField: () => void;
  onRemoveField: (id: string) => void;
  onOpenPasswordGenerator: (fieldId: string) => void;
  onMoveField: (id: string, delta: -1 | 1) => void;
  onDropField: (id: string, targetIndex: number) => void;
  moveAnnouncement: string;
}

const SortableFieldEditor = memo(function SortableFieldEditor({ index, registerMetadataEditor, ...props }: FieldEditorProps & {
  index: number;
  registerMetadataEditor: AccountFieldsSectionProps["registerMetadataEditor"];
}) {
  const metadataRef = useCallback((editor: FieldEditorMetadataHandle | null) => {
    registerMetadataEditor(props.field.id, editor);
  }, [registerMetadataEditor, props.field.id]);
  return <FieldEditor {...props} metadataRef={metadataRef} {...useSortableField(props.field.id, index)} />;
});

export function AccountFieldsSection({
  fields,
  showErrors,
  autoEditFieldId,
  metadataIssue,
  registerMetadataEditor,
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

      <SortableFieldList testId="account-field-editor-list" moveAnnouncement={moveAnnouncement} onDropField={onDropField}>
        {fields.map((field, index) => (
          <SortableFieldEditor
            key={field.id}
            index={index}
            testId="account-field-editor"
            field={field}
            autoEdit={field.id === autoEditFieldId}
            metadataIssue={metadataIssue?.id === field.id ? metadataIssue : null}
            registerMetadataEditor={registerMetadataEditor}
            canMoveUp={index > 0}
            canMoveDown={index < fields.length - 1}
            onMove={onMoveField}
            showErrors={showErrors}
            onUpdate={onUpdateField}
            onRemove={onRemoveField}
            onGeneratePassword={onOpenPasswordGenerator}
          />
        ))}
      </SortableFieldList>
    </>
  );
}
