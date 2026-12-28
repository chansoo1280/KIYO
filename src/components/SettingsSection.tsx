import type { ReactNode } from "react";

interface SettingsSectionProps {
  title?: string;
  children: ReactNode;
}

export function SettingsSection({ title, children }: SettingsSectionProps) {
  return (
    <section className="space-y-2 text-left">
      {title && (
        <h2 className="text-sm font-semibold text-[var(--color-text)]">
          {title}
        </h2>
      )}
      <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] px-3">{children}</div>
    </section>
  );
}

export default SettingsSection;