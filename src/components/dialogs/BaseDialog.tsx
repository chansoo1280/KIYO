import { useId } from "react";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { ModalOverlay } from "./ModalOverlay";

interface BaseDialogProps {
  open: boolean;
  title: string;
  description?: string;
  children?: ReactNode;
  onClose: () => void;
  className?: string;
  showCloseButton?: boolean;
}

export const BaseDialog = ({
  open,
  title,
  description,
  children,
  onClose,
  className = "",
  showCloseButton = true,
}: BaseDialogProps) => {
  const titleId = useId();

  if (!open) return null;

  return (
    <ModalOverlay
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] px-4 py-[max(16px,env(safe-area-inset-top))]"
      labelledBy={titleId}
      onClose={onClose}
    >
      <div
            className={`w-full min-w-0 max-w-md max-h-[min(90svh,calc(100dvh-32px-env(safe-area-inset-bottom)-env(safe-area-inset-top)))] overflow-y-auto overscroll-contain rounded-xl bg-[var(--color-bg)] p-[18px] text-left shadow-md ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="m-0 break-words text-xl font-semibold text-[var(--color-text-h)]">{title}</h2>
            {description && (
              <p className="mt-2 text-sm text-[var(--color-text)]">{description}</p>
            )}
          </div>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              className="grid size-[44px] shrink-0 place-items-center rounded-lg text-[var(--color-text)] hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
              aria-label="닫기"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        {children}
      </div>
    </ModalOverlay>
  );
};

export default BaseDialog;