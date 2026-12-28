import type { ReactNode } from "react";

interface SettingsRowProps {
  label: ReactNode;
  children: ReactNode;
}

export function SettingsRow({ label, children }: SettingsRowProps) {
  return (
    <div className="flex min-h-[56px] items-center justify-between gap-3 px-1 py-2.5 text-sm text-[var(--color-text)]">
      <div className="min-w-0 flex-1 break-words text-base font-medium text-[var(--color-text-h)]">{label}</div>
      <div className="min-w-0 max-w-[60%] shrink-0">{children}</div>
    </div>
  );
}

export default SettingsRow;