import type { ReactNode } from "react";

interface FieldCardProps {
  label?: string;
  density?: "compact" | "comfy";
  testId?: string;
  children: ReactNode;
}

export function FieldCard({ label, density = "compact", testId, children }: FieldCardProps) {
  const paddingClass = density === "comfy" ? "p-4" : "px-4 py-3";
  return (
    <div
      data-testid={testId}
      className={`rounded-2xl border border-[var(--color-border)] bg-[var(--color-code-bg)] text-left ${paddingClass}`}
    >
      {label && (
        <>
          <p className="text-xs font-semibold uppercase tracking-label text-[var(--color-text)]">
            {label}
          </p>
          <div className="mt-1">{children}</div>
        </>
      )}
      {!label && children}
    </div>
  );
}

export default FieldCard;