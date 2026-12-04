import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  leftActions?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, leftActions, actions }: PageHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3">
      {leftActions}
      <h1 className="text-3xl font-semibold text-[var(--color-text-h)]">{title}</h1>
      {actions}
    </header>
  );
}

export default PageHeader;