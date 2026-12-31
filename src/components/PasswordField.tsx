import { useState } from "react";
import { CLIPBOARD_CLEAR_SECONDS, useClipboard } from "@/hooks/useClipboard";
import { GENERATE_SVG } from "@/components/icons";
import { Check, Copy, Eye, EyeOff } from "lucide-react";

interface PasswordFieldProps {
  mode: "view" | "edit";
  value: string;
  onChange?: (value: string) => void;
  onGenerate?: () => void;
  onCopy?: (value: string) => void;
  valueName?: string;
  inputLabel?: string;
}

export function PasswordField({
  mode,
  value,
  onChange,
  onGenerate,
  onCopy,
  valueName = "비밀번호",
  inputLabel,
}: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  const { copy, copied } = useClipboard({ trackRemainingTime: false });
  const handleCopy = onCopy ?? ((v: string) => copy(v, { secret: true }));

  if (mode === "view") {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className={`font-semibold text-[var(--color-text-h)] flex-1${isVisible ? " font-mono slashed-zero break-all" : ""}`}>
          {isVisible ? value : "••••••••"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVisible(!isVisible)}
            className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg bg-[var(--color-utility-bg)] text-[var(--color-text)] hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] transition-colors"
            aria-label={isVisible ? `${valueName} 숨기기` : `${valueName} 보이기`}
          >
            {isVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => handleCopy(value)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg bg-[var(--color-utility-bg)] px-2 text-xs font-semibold text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
              aria-label={`${valueName} 복사`}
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
          )}
          <span role="status" className="sr-only">
            {copied ? `복사했습니다. ${CLIPBOARD_CLEAR_SECONDS}초 뒤 클립보드에서 지워집니다.` : ""}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 flex min-w-0 items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] focus-within:border-[var(--color-accent)]">
      <input
        type={isVisible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono slashed-zero text-sm text-[var(--color-text-h)] outline-none"
        data-field-value="true"
        aria-label={inputLabel}
      />
      <div className="flex shrink-0 items-center pr-1">
        <button
          type="button"
          onClick={() => setIsVisible(!isVisible)}
          className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg text-[var(--color-text)] hover:bg-[var(--color-utility-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] transition-colors"
          aria-label={isVisible ? `${valueName} 숨기기` : `${valueName} 보이기`}
        >
          {isVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
        {onGenerate && (
          <button
            type="button"
            onClick={onGenerate}
            className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg text-[var(--color-text)] hover:bg-[var(--color-utility-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] transition-colors"
            aria-label="비밀번호 생성"
          >
            {GENERATE_SVG}
          </button>
        )}
      </div>
    </div>
  );
}

export default PasswordField;