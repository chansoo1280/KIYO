export function AppLogo({ size = 48 }: { size?: number }) {
  return (
    <span
      role="img"
      aria-label="KIYO"
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-2xl bg-[var(--color-accent-bg)] text-[var(--color-accent)]"
    >
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="10" width="16" height="11" rx="3" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        <path d="M10.5 13.5v5M10.5 16l3-2.5M11.5 16l2.5 2.5" />
      </svg>
    </span>
  );
}

export default AppLogo;
