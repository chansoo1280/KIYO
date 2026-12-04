import type { ReactNode } from "react";

interface ErrorMessageProps {
  items: string | string[] | null | undefined;
  testId?: string;
  className?: string;
}

export const ErrorMessage = ({
  items,
  testId,
  className = "",
}: ErrorMessageProps): ReactNode => {
  if (!items) return null;

  if (Array.isArray(items) && items.length === 0) return null;

  if (typeof items === "string") {
    return (
      <p
        role="alert"
        data-testid={testId}
        className={`mt-4 rounded-md border border-[var(--color-error)]/20 bg-[var(--color-error)]/10 px-3 py-2 text-sm font-medium text-[var(--color-error)] ${className}`}
      >
        {items}
      </p>
    );
  }

  return (
    <div className={`rounded-2xl border border-[var(--color-error)]/20 bg-[var(--color-error)]/10 p-4 dark:border-[var(--color-error)]/40 dark:bg-[var(--color-error)]/20 ${className}`}>
      <ul className="space-y-1 text-sm text-[var(--color-error)] dark:text-[var(--color-error)]" role="alert" data-testid={testId}>
        {items.map((err, i) => (
          <li key={i}>• {err}</li>
        ))}
      </ul>
    </div>
  );
};

export default ErrorMessage;