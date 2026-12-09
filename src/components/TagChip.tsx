import { X } from "lucide-react";

interface TagChipProps {
  label: string;
  onRemove?: () => void;
  onClick?: () => void;
  selected?: boolean;
  testId?: string;
  "aria-label"?: string;
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-second)] focus-visible:ring-offset-2";

export function TagChip({
  label,
  onRemove,
  onClick,
  selected = false,
  testId,
  "aria-label": ariaLabel,
}: TagChipProps) {
  const chipClass = `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase transition-colors ${
    selected
      ? "border-[var(--color-accent-second)] bg-[var(--color-accent-second)] text-[var(--color-bg)]"
      : "border-[var(--color-accent-second)]/50 bg-transparent text-[var(--color-accent-second)]"
  }`;

  const content = (
    <>
      <span
        className={`h-1.5 w-1.5 rounded-full ${selected ? "bg-[var(--color-bg)]" : "bg-[var(--color-accent-second)]"}`}
        aria-hidden="true"
      />
      {label}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        aria-label={ariaLabel ?? `태그 필터: ${label}`}
        onClick={onClick}
        data-testid={testId}
        className={`${chipClass} hover:opacity-80 ${focusRing}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={chipClass} data-testid={testId}>
      {content}
      {onRemove && (
        <button
          type="button"
          aria-label={ariaLabel ?? `${label} 태그 삭제`}
          onClick={onRemove}
          className={`-mr-1 ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full hover:opacity-70 ${focusRing}`}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

export default TagChip;
