import { useCallback } from "react";
import type { ReactNode, ComponentProps } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { Accessibility, PointerSensor } from "@dnd-kit/dom";

interface SortableFieldListProps {
  testId: string;
  moveAnnouncement: string;
  onDropField: (id: string, targetIndex: number) => void;
  children: ReactNode;
}

const accessibility = Accessibility.configure({
  screenReaderInstructions: { draggable: "위 또는 아래 방향키로 항목을 한 칸 이동할 수 있습니다." },
  announcements: {
    dragstart: () => "항목을 이동하고 있습니다.",
    dragend: () => "항목 이동을 종료했습니다.",
  },
});

const sensors = [PointerSensor];
const plugins: ComponentProps<typeof DragDropProvider>["plugins"] = (defaults) =>
  defaults.map((plugin) => plugin === Accessibility ? accessibility : plugin);

export function SortableFieldList({ testId, moveAnnouncement, onDropField, children }: SortableFieldListProps) {
  const handleDragEnd = useCallback<NonNullable<ComponentProps<typeof DragDropProvider>["onDragEnd"]>>(({ operation, canceled }) => {
    const { source } = operation;
    if (!canceled && isSortable(source) && source.initialIndex !== source.index) {
      onDropField(String(source.id), source.index);
    }
  }, [onDropField]);
  return (
    <>
      <DragDropProvider
        sensors={sensors}
        plugins={plugins}
        onDragEnd={handleDragEnd}
      >
        <div className="space-y-2" data-testid={testId}>{children}</div>
      </DragDropProvider>
      <p className="sr-only" aria-live="polite">{moveAnnouncement}</p>
    </>
  );
}
