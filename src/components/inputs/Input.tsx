import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { forwardRef, createElement } from "react";
import { ChevronDown } from "lucide-react";

export type InputSize = "sm" | "md" | "lg";
export type InputVariant = "default" | "readonly" | "error" | "disabled";

interface BaseProps {
  as?: "input" | "select" | "textarea";
  size?: InputSize;
  variant?: InputVariant;
  width?: string;
  label?: string;
  errorId?: string;
  helperText?: string;
}

const sizeStyles: Record<InputSize, string> = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-3 py-2 text-sm",
  lg: "px-4 py-3 text-base",
};

const variantStyles: Record<InputVariant, string> = {
  default: "bg-[var(--color-bg)] text-[var(--color-text-h)] border-[var(--color-border)]",
  readonly: "bg-[var(--color-code-bg)] text-[var(--color-text-muted)] border-[var(--color-border)] cursor-default",
  error: "bg-[var(--color-bg)] text-[var(--color-text-h)] border-[var(--color-error)]",
  disabled: "bg-[var(--color-bg)] text-[var(--color-text-muted)] border-[var(--color-border)] opacity-50 cursor-not-allowed",
};

const baseStyles =
  "rounded-lg border outline-none transition focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20 focus:border-[var(--color-accent)] disabled:opacity-50 disabled:cursor-not-allowed";

type InputProps =
  & BaseProps
  & Omit<InputHTMLAttributes<HTMLInputElement>, "size">
  & Omit<SelectHTMLAttributes<HTMLSelectElement>, "size">
  & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "size">;

export const Input = forwardRef<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, InputProps>(
  ({ as = "input", size = "md", variant = "default", width, label, errorId, helperText, className = "", ...rest }, ref) => {
    const isSelect = as === "select";
    const cn = `${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} w-full${as !== "textarea" ? " min-h-[44px]" : ""}${isSelect ? " appearance-none pr-9" : ""} ${className}`;
    const widthStyle = width ? { width } : undefined;

    const ariaProps: Record<string, unknown> = {};
    if (variant === "error") {
      ariaProps["aria-invalid"] = true;
      if (errorId) ariaProps["aria-describedby"] = errorId;
    }
    if (variant === "readonly") ariaProps["aria-readonly"] = true;
    if (variant === "disabled") ariaProps["aria-disabled"] = true;

    const control = createElement(as, {
      ref: ref as React.Ref<HTMLInputElement>,
      className: cn,
      style: isSelect ? undefined : widthStyle,
      disabled: variant === "disabled" || (rest as { disabled?: boolean }).disabled,
      readOnly: variant === "readonly" || (rest as { readOnly?: boolean }).readOnly,
      ...ariaProps,
      ...rest,
    });

    const inputEl = isSelect ? (
      <div className={`relative${width ? " shrink-0" : " w-full min-w-0"}`} style={widthStyle}>
        {control}
        <ChevronDown
          aria-hidden="true"
          className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]${
            variant === "disabled" || (rest as { disabled?: boolean }).disabled ? " opacity-50" : ""
          }`}
        />
      </div>
    ) : (
      control
    );

    if (!label && !helperText) return inputEl;

    const inputId = (rest as { id?: string }).id;
    return (
      <div>
        {label && (
          <label htmlFor={inputId} className="block text-left text-sm font-medium text-[var(--color-text)] mb-1">
            {label}
          </label>
        )}
        {inputEl}
        {helperText && <p className="mt-1 text-xs text-[var(--color-text-muted)]">{helperText}</p>}
      </div>
    );
  },
);