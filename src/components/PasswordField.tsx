import { useState } from "react";
import { useClipboard } from "@/hooks/useClipboard";
import { EYE_OPEN_SVG, EYE_CLOSED_SVG, GENERATE_SVG } from "@/components/icons";
import { Copy } from "lucide-react";

interface PasswordFieldProps {
  mode: "view" | "edit";
  value: string;
  onChange?: (value: string) => void;
  onGenerate?: () => void;
  onCopy?: (value: string) => void;
}

export function PasswordField({
  mode,
  value,
  onChange,
  onGenerate,
  onCopy,
}: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  const { copy } = useClipboard();
  const handleCopy = onCopy ?? ((v: string) => copy(v));

  if (mode === "view") {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-[var(--color-text-h)] flex-1">
          {isVisible ? value : "••••••••"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVisible(!isVisible)}
            className="text-[var(--color-text)] hover:text-[var(--color-accent)] transition-colors"
            aria-label={isVisible ? "비밀번호 숨기기" : "비밀번호 보이기"}
          >
            {isVisible ? EYE_CLOSED_SVG : EYE_OPEN_SVG}
          </button>
          <button
            type="button"
            onClick={() => handleCopy(value)}
            className="rounded-md bg-[var(--color-accent-bg)] px-3 py-1.5"
            aria-label="비밀번호 복사"
          >
            <Copy size={14} strokeWidth={2} />
          </button>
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
        className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 pr-12 text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)]"
        data-field-value="true"
      />
      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setIsVisible(!isVisible)}
          className="text-[var(--color-text)] hover:text-[var(--color-accent)] transition-colors"
          aria-label={isVisible ? "비밀번호 숨기기" : "비밀번호 보이기"}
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