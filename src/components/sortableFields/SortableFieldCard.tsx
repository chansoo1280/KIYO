import { useCallback, useLayoutEffect, useRef } from "react";
import type { ReactNode, Ref } from "react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";
import { fieldButtonClass } from "./fieldButtonClass";

export interface SortableFieldCardProps {
  fieldId: string;
  fieldName: string;
  fieldLabel: string;
  testId?: string;
  slotRef?: Ref<HTMLDivElement>;
  cardRef?: Ref<HTMLDivElement>;
  handleRef?: (element: HTMLButtonElement | null) => void;
  dragging?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove?: (delta: -1 | 1) => void;
  header: ReactNode;
  notice?: ReactNode;
  children: ReactNode;
}

const moveButtonClass = "flex h-[22px] shrink-0 items-center justify-center rounded-sm bg-[var(--color-utility-bg)] text-[var(--color-text-h)] hover:bg-[var(--color-border)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]";

export function SortableFieldCard({
  fieldId,
  fieldName,
  fieldLabel,
  testId,
  slotRef,
  cardRef,
  handleRef,
  dragging = false,
  canMoveUp,
  canMoveDown,
  onMove,
  header,
  notice,
  children,
}: SortableFieldCardProps) {
  const handleElement = useRef<HTMLButtonElement | null>(null);
  const pendingMoveFocus = useRef<HTMLButtonElement | null>(null);
  const setHandleRef = useCallback((element: HTMLButtonElement | null) => {
    handleElement.current = element;
    handleRef?.(element);
  }, [handleRef]);

  const move = (button: HTMLButtonElement, delta: -1 | 1) => {
    if (dragging || !onMove || (delta === -1 ? !canMoveUp : !canMoveDown)) return;
    if (button.ownerDocument.activeElement === button) pendingMoveFocus.current = button;
    onMove(delta);
  };

  // The keyed DOM card moves synchronously. Restore only focus from that move;
  // when an arrow becomes disabled at a boundary, continue via its drag handle.
  useLayoutEffect(() => {
    const button = pendingMoveFocus.current;
    if (!button) return;
    pendingMoveFocus.current = null;
    const doc = button.ownerDocument;
    if (doc.activeElement !== button && doc.activeElement !== doc.body) return;
    const target = button.isConnected && !button.disabled ? button : handleElement.current;
    if (target && doc.activeElement !== target) target.focus({ preventScroll: true });
  });

  return (
    <div ref={slotRef} data-drop-slot={dragging || undefined} className={dragging ? "rounded-lg bg-[var(--color-accent-bg)] outline-2 -outline-offset-2 outline-dashed outline-[var(--color-accent)]" : undefined}>
      <div ref={cardRef} data-testid={testId} data-field-id={fieldId} data-field-label={fieldLabel} data-dragging={dragging || undefined} className={`grid grid-cols-[44px_minmax(0,1fr)] gap-x-2 gap-y-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-code-bg)] p-2 ${dragging ? "shadow-lg ring-1 ring-[var(--color-accent)]" : ""}`}>
        <button
          type="button"
          aria-label={`${fieldName} 순서 드래그`}
          className={`${fieldButtonClass} touch-none cursor-grab active:cursor-grabbing`}
          ref={setHandleRef}
          aria-keyshortcuts="ArrowUp ArrowDown"
          onKeyDown={(event) => {
            if (dragging) return;
            if (event.key === "ArrowUp" && canMoveUp) { event.preventDefault(); move(event.currentTarget, -1); }
            if (event.key === "ArrowDown" && canMoveDown) { event.preventDefault(); move(event.currentTarget, 1); }
          }}
        >
          <GripVertical size={17} aria-hidden="true" />
        </button>

        <div className="min-w-0 flex flex-wrap items-center gap-1">{header}</div>

        {notice}
        <div className="col-start-1 -my-[2px] flex h-[48px] w-[44px] flex-col gap-[4px] self-start">
          <button type="button" className={moveButtonClass} disabled={!canMoveUp} onClick={(event) => move(event.currentTarget, -1)} aria-label={`${fieldName} 위로 이동`}><ChevronUp size={15} aria-hidden="true" /></button>
          <button type="button" className={moveButtonClass} disabled={!canMoveDown} onClick={(event) => move(event.currentTarget, 1)} aria-label={`${fieldName} 아래로 이동`}><ChevronDown size={15} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
