import type { ReactNode } from "react";

interface SettingsSectionProps {
  title?: string;
  children: ReactNode;
}

export function SettingsSection({ title, children }: SettingsSectionProps) {
  return (
    <div>
      {title && (
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-section text-[var(--color-text)]">
          {title}
        </h2>
      )}
      <div className="space-y-3">{children}</div>
    </div>
  );
}

export default SettingsSection;