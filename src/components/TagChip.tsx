interface TagChipProps {
  label: string;
  onRemove?: () => void;
  onClick?: () => void;
  selected?: boolean;
  testId?: string;
  "aria-label"?: string;
}

export function TagChip({
  label,
  onRemove,
  onClick,
  selected = false,
  testId,
  "aria-label": ariaLabelOverride,
}: TagChipProps) {
  const isRemovable = !!onRemove;
  const isClickable = !!onClick;

  const defaultAriaLabel = isRemovable
    ? `${label} 태그 삭제`
    : isClickable
      ? `태그 필터: ${label}`
      : label;

  return (
    <button
      type="button"
      role={isClickable ? "button" : undefined}
      aria-pressed={isClickable ? selected : undefined}
      aria-label={ariaLabelOverride ?? defaultAriaLabel}
      onClick={onClick || onRemove}
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--color-accent-border)] px-2.5 py-0.5 text-xs font-bold uppercase transition-colors ${
        selected
          ? "bg-[var(--color-accent)] text-white border-[var(--color-accent)]"
          : "bg-[var(--color-accent-bg)] text-[var(--color-accent)]"
      } ${isRemovable || isClickable ? "hover:opacity-80 focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] focus:ring-offset-2" : ""}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]"
        aria-hidden="true"
      />
      {label}
      {isRemovable && (
        <span
          className="ml-1 text-[var(--color-accent)]"
          aria-hidden="true"
        >
          ✕
        </span>
      )}
    </button>
  );
}

export default TagChip;
