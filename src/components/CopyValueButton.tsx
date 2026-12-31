import { Check, Copy } from "lucide-react";
import { CLIPBOARD_CLEAR_SECONDS, useClipboard } from "@/hooks/useClipboard";

interface CopyValueButtonProps {
  value: string;
  label: string;
}

export function CopyValueButton({ value, label }: CopyValueButtonProps) {
  const { copy, copied } = useClipboard({ trackRemainingTime: false });
  if (!value) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => void copy(value)}
        className="flex shrink-0 items-center gap-1 min-h-[44px] min-w-[44px] justify-center rounded-lg bg-[var(--color-utility-bg)] px-2 text-xs font-semibold text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
        aria-label={`${label} 복사`}
        data-copied={copied ? "true" : undefined}
      >
        {copied ? (
          <>
            <Check size={18} strokeWidth={2} />
            복사됨
          </>
        ) : (
          <Copy size={18} strokeWidth={2} />
        )}
      </button>
      <span role="status" className="sr-only">
        {copied ? `복사했습니다. ${CLIPBOARD_CLEAR_SECONDS}초 뒤 클립보드에서 지워집니다.` : ""}
      </span>
    </>
  );
}

export default CopyValueButton;
