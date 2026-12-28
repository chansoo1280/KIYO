import type { ReactNode } from "react";

interface PageShellProps {
  children: ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl";
  withBottomTabs?: boolean;
}

const MAX_WIDTH_MAP: Record<NonNullable<PageShellProps["maxWidth"]>, string> = {
  sm: "max-w-md",
  md: "max-w-2xl",
  lg: "max-w-3xl",
  xl: "max-w-4xl",
};

export function PageShell({ children, maxWidth, withBottomTabs }: PageShellProps) {
  const maxWidthClass = maxWidth ? MAX_WIDTH_MAP[maxWidth] : "";
  return (
    <main
      className={`min-h-svh bg-[var(--color-bg)] px-[18px] pt-3 text-left${
        withBottomTabs ? " pb-[calc(104px+env(safe-area-inset-bottom))]" : " pb-[calc(48px+env(safe-area-inset-bottom))]"
      }`}
    >
      <div
        className={`mx-auto flex w-full flex-col gap-4${
          maxWidthClass ? ` ${maxWidthClass}` : ""
        }`}
      >
        {children}
      </div>
    </main>
  );
}

export default PageShell;