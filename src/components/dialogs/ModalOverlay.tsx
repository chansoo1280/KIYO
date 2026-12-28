import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { pushDialogBackHandler } from "@/navigation/backButtonOverride";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ModalOverlayProps {
  labelledBy: string;
  className: string;
  onClose: () => void;
  closeOnBackdrop?: boolean;
  children: ReactNode;
}

export function ModalOverlay({
  labelledBy,
  className,
  onClose,
  closeOnBackdrop = true,
  children,
}: ModalOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => document.activeElement);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (overlay && !overlay.contains(document.activeElement)) {
      overlay.focus({ preventScroll: true });
    }
    const removeBackHandler = pushDialogBackHandler(() => onCloseRef.current());
    return () => {
      removeBackHandler();
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [opener]);

  const keepFocusInside = (event: KeyboardEvent<HTMLDivElement>) => {
    const overlay = event.currentTarget;
    const items = Array.from(overlay.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (item) => !item.closest("[hidden]"),
    );
    const first = items[0] ?? overlay;
    const last = items[items.length - 1] ?? overlay;
    const active = document.activeElement;
    const leaving = event.shiftKey ? active === first || active === overlay : active === last;
    if (!leaving && items.length > 0) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || (event.target instanceof HTMLElement && event.target.closest('[role="dialog"]') !== event.currentTarget)) return;
    if (event.key === "Tab") keepFocusInside(event);
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <div
      ref={overlayRef}
      tabIndex={-1}
      className={`outline-none ${className}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={closeOnBackdrop ? onClose : undefined}
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>
  );
}
