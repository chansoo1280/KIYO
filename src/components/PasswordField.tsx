import { useState } from "react";
import { CLIPBOARD_CLEAR_SECONDS, useClipboard } from "@/hooks/useClipboard";
import { EYE_OPEN_SVG, EYE_CLOSED_SVG, GENERATE_SVG } from "@/components/icons";
import { Check, Copy } from "lucide-react";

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
  const { copy, copied } = useClipboard();
  const handleCopy = onCopy ?? ((v: string) => copy(v));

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
            className="text-[var(--color-text)] hover:text-[var(--color-accent)] transition-colors"
            aria-label={isVisible ? `${valueName} 숨기기` : `${valueName} 보이기`}
          >
            {isVisible ? EYE_CLOSED_SVG : EYE_OPEN_SVG}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => handleCopy(value)}
              className="flex items-center gap-1 rounded-md bg-[var(--color-accent-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)]"
              aria-label={`${valueName} 복사`}
              data-copied={copied ? "true" : undefined}
            >
              {copied ? (
                <>
                  <Check size={14} strokeWidth={2} />
                  복사됨
                </>
              ) : (
                <Copy size={14} strokeWidth={2} />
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
    <div className="mt-2 relative">
      <input
        type={isVisible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 pr-12 font-mono slashed-zero text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)]"
        data-field-value="true"
        aria-label={inputLabel}
      />
      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setIsVisible(!isVisible)}
          className="text-[var(--color-text)] hover:text-[var(--color-accent)] transition-colors"
          aria-label={isVisible ? `${valueName} 숨기기` : `${valueName} 보이기`}
        >
          {isVisible ? EYE_CLOSED_SVG : EYE_OPEN_SVG}
        </button>
        {onGenerate && (
          <button
            type="button"
            onClick={onGenerate}
            className="text-[var(--color-text)] hover:text-[var(--color-accent)] transition-colors"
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