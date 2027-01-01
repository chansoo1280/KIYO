import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  leftActions?: ReactNode;
  actions?: ReactNode;
  titleVariant?: "default" | "tag" | "full";
  titleIcon?: ReactNode;
  titleTestId?: string;
}

const TITLE_CLASS: Record<NonNullable<PageHeaderProps["titleVariant"]>, string> = {
  default: "m-0 min-w-0 truncate text-2xl leading-normal font-semibold text-[var(--color-text-h)]",
  tag: "m-0 min-w-0 truncate rounded-full leading-normal border border-[var(--color-accent-second)]/50 bg-[var(--color-accent-second-bg)] px-5 py-2 text-xl font-bold text-[var(--color-accent-second)]",
  full: "my-0 min-w-0 text-left text-2xl leading-normal font-semibold text-[var(--color-text-h)] [overflow-wrap:anywhere]",
};

export function PageHeader({
  title,
  leftActions,
  actions,
  titleVariant = "default",
  titleIcon,
  titleTestId,
}: PageHeaderProps) {
  const heading = (
    <h1 className={TITLE_CLASS[titleVariant]} data-testid={titleTestId} title={title}>
      {title}
    </h1>
  );

  if (titleVariant === "full") {
    return (
      <header className="space-y-3">
        <div className="flex min-h-[56px] items-center justify-between gap-3">
          {leftActions}
          {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
        <div className="flex items-center gap-3">
          {titleIcon}
          {heading}
        </div>
      </header>
    );
  }

  return (
    <header className="flex min-h-[56px] items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {leftActions}
        {titleIcon}
        {heading}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export default PageHeader;
