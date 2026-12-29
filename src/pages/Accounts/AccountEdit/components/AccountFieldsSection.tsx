import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { Accessibility, Feedback, PointerSensor } from "@dnd-kit/dom";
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

function SortableFieldEditor({ index, ...props }: FieldEditorProps & { index: number }) {
  const { ref, handleRef, isDragging, isDropping } = useSortable({
    id: props.field.id,
    index,
    transition: { duration: 180, easing: "ease-out", idle: false },
    plugins: (defaults) => [...defaults, feedback],
  });
  return <FieldEditor {...props} rootRef={ref} handleRef={handleRef} dragging={isDragging || isDropping} />;
}

const feedback = Feedback.configure({ feedback: "move" });
const accessibility = Accessibility.configure({
  screenReaderInstructions: { draggable: "위 또는 아래 방향키로 항목을 한 칸 이동할 수 있어요." },
  announcements: {
    dragstart: () => "항목을 이동하고 있어요.",
    dragend: () => "항목 이동을 종료했어요.",
  },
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

      <DragDropProvider
        sensors={[PointerSensor]}
        plugins={(defaults) => defaults.map((plugin) => plugin === Accessibility ? accessibility : plugin)}
        onDragEnd={({ operation, canceled }) => {
          const { source } = operation;
          if (!canceled && isSortable(source) && source.initialIndex !== source.index) {
            onDropField(String(source.id), source.index);
          }
        }}
      >
        <div className="space-y-2" data-testid="account-field-editor-list">
          {fields.map((field, index) => (
            <SortableFieldEditor
              key={field.id}
              index={index}
              testId="account-field-editor"
              field={field}
              autoEdit={field.id === autoEditFieldId}
              metadataIssue={metadataIssue?.id === field.id ? metadataIssue : null}
              metadataRef={(editor) => registerMetadataEditor(field.id, editor)}
              canMoveUp={index > 0}
              canMoveDown={index < fields.length - 1}
              onMove={onMoveField}
              showErrors={showErrors}
              onUpdate={onUpdateField}
              onRemove={onRemoveField}
              onGeneratePassword={onOpenPasswordGenerator}
            />
          ))}
        </div>
      </DragDropProvider>
      <p className="sr-only" aria-live="polite">{moveAnnouncement}</p>
    </>
  );
}
