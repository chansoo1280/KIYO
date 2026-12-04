import type { ReactNode } from "react";

interface SettingsRowProps {
  label: ReactNode;
  children: ReactNode;
}

export function SettingsRow({ label, children }: SettingsRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-4 text-sm text-[var(--color-text)]">
      <div className="break-words min-w-0 max-w-full">{label}</div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

export default SettingsRow;