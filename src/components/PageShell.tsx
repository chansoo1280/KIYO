import type { ReactNode } from "react";

interface PageShellProps {
  children: ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl";
  withBottomTabs?: boolean;
  /**
   * fill: viewport height를 채우고 내부 자식이 flex로 높이를 분배하도록 합니다.
   * 가상화 리스트처럼 자체 스크롤 컨테이너가 필요한 경우 사용합니다.
   */
  fill?: boolean;
}

const MAX_WIDTH_MAP: Record<NonNullable<PageShellProps["maxWidth"]>, string> = {
  sm: "max-w-md",
  md: "max-w-2xl",
  lg: "max-w-3xl",
  xl: "max-w-4xl",
};

export function PageShell({ children, maxWidth, withBottomTabs, fill }: PageShellProps) {
  const maxWidthClass = maxWidth ? MAX_WIDTH_MAP[maxWidth] : "";
  return (
    <main
      className={`${fill ? "h-svh overflow-hidden" : "min-h-svh"} bg-[var(--color-bg)] px-5 py-8${
        withBottomTabs ? " pb-28" : ""
      }`}
    >
      <div
        className={`mx-auto flex w-full flex-col gap-6${
          fill ? " h-full min-h-0" : ""
        }${
          maxWidthClass ? ` ${maxWidthClass}` : ""
        }`}
      >
        {children}
      </div>
    </main>
  );
}

export default PageShell;