import { useState } from "react";

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  testId?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  testId,
}: SwitchProps) {
  const [pressed, setPressed] = useState(false);

  const toggle = () => {
    setPressed(true);
    onChange(!checked);
  };

  const handleClick = () => {
    if (disabled) return;
    toggle();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label} ${checked ? "켜짐" : "꺼짐"}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      data-testid={testId}
      className={`relative inline-flex h-[44px] w-[44px] items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
    >
      <span aria-hidden="true" className={`relative flex h-[24px] w-[44px] items-center rounded-full border ${pressed ? "transition-colors" : ""} ${checked ? "border-[var(--color-action)] bg-[var(--color-action)]" : "border-[var(--color-border)] bg-[var(--color-utility-bg)]"}`}>
        <span className={`inline-block size-[16px] rounded-full ${pressed ? "transition-transform" : ""} ${checked ? "translate-x-[23px] bg-white" : "translate-x-[3px] bg-[var(--color-text)]"}`} />
      </span>
    </button>
  );
}

export default Switch;
