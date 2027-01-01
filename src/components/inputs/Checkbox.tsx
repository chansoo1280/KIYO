import type { InputHTMLAttributes, ReactNode } from "react";

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  label: ReactNode;
  checked: boolean;
  errorId?: string;
}

export const Checkbox = ({ label, errorId, className = "", ...props }: CheckboxProps) => {
  return (
    <label className="flex min-h-[44px] items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        className={`size-[18px] shrink-0 rounded border-[var(--color-border)] accent-[var(--color-action)] focus:ring-2 focus:ring-[var(--color-accent)]/20 ${className}`}
        aria-describedby={errorId}
        {...props}
      />
      <span className="text-sm text-[var(--color-text)]">{label}</span>
    </label>
  );
};