import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  leftActions?: ReactNode;
  actions?: ReactNode;
  titleVariant?: "default" | "tag";
  titleIcon?: ReactNode;
  titleTestId?: string;
}

const TITLE_CLASS: Record<NonNullable<PageHeaderProps["titleVariant"]>, string> = {
  default: "min-w-0 truncate text-3xl leading-normal font-semibold text-[var(--color-text-h)]",
  tag: "min-w-0 truncate rounded-full leading-normal border border-[var(--color-accent-second)]/50 bg-[var(--color-accent-second-bg)] px-5 py-2 text-xl font-bold text-[var(--color-accent-second)]",
};

export function PageHeader({
  title,
  leftActions,
  actions,
  titleVariant = "default",
  titleIcon,
  titleTestId,
}: PageHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {leftActions}
        {titleIcon}
        <h1 className={TITLE_CLASS[titleVariant]} data-testid={titleTestId} title={title}>
          {title}
        </h1>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export default PageHeader;
