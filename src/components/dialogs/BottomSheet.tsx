import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Drawer } from "@base-ui/react/drawer";
import { pushDialogBackHandler } from "@/navigation/backButtonOverride";

// 결정: docs/decisions/0009-base-ui-drawer.md
interface BottomSheetProps {
  labelledBy: string;
  covered?: boolean;
  onClosed: () => void;
  children: (close: () => void) => ReactNode;
}

const FRAME = "fixed inset-x-0 top-0 bottom-[calc(28px+env(safe-area-inset-bottom))] z-50";
const EASING = "ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none";

export function BottomSheet({ labelledBy, covered = false, onClosed, children }: BottomSheetProps) {
  const [open, setOpen] = useState(true);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [opener] = useState(() => document.activeElement);
  const popupRef = useRef<HTMLDivElement>(null);
  const closedRef = useRef(false);
  const close = () => setOpen(false);

  useEffect(() => pushDialogBackHandler(() => setOpen(false)), []);

  useEffect(() => () => {
    if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
      opener.focus({ preventScroll: true });
    }
  }, [opener]);

  const handleOpenChangeComplete = (nextOpen: boolean) => {
    if (nextOpen || closedRef.current) return;
    closedRef.current = true;
    onClosed();
  };

  return (
    <>
    <div ref={setContainer} className="absolute" />
    <Drawer.Root
      open={open}
      modal="trap-focus"
      disablePointerDismissal={covered}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !covered) close();
      }}
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <Drawer.Portal container={container} inert={covered} aria-hidden={covered || undefined}>
        <Drawer.Backdrop
          className={`${FRAME} bg-[var(--color-overlay)] opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-300 data-ending-style:opacity-0 data-swiping:duration-0 starting:opacity-0 ${EASING}`}
        />
        <Drawer.Viewport className={`${FRAME} flex items-end justify-center overflow-clip`}>
          <Drawer.Popup
            ref={popupRef}
            aria-modal="true"
            aria-labelledby={labelledBy}
            initialFocus={() => popupRef.current?.contains(document.activeElement) ? false : popupRef.current}
            finalFocus={false}
            className={`flex max-h-[min(86svh,100%)] w-full max-w-lg flex-col rounded-t-3xl bg-[var(--color-bg)] px-5 pt-3 pb-3 text-left shadow-xl outline-none [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-300 data-ending-style:pointer-events-none data-ending-style:[transform:translateY(100%)] data-ending-style:duration-[calc(var(--drawer-swipe-strength)*300ms)] data-swiping:duration-0 data-swiping:select-none starting:[transform:translateY(100%)] ${EASING}`}
          >
            <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-[var(--color-border)]" />
            {children(close)}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
    </>
  );
}
