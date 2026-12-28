import { ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ICON_OPTIONS } from "@/constants/icons";

interface IconPickerProps {
  value: string;
  onChange: (icon: string) => void;
}

const IconPicker = ({ value, onChange }: IconPickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node) &&
        panelRef.current &&
        !panelRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" onKeyDown={(event) => { if (isOpen && event.key === "Escape") { event.stopPropagation(); setIsOpen(false); buttonRef.current?.focus(); } }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="아이콘 변경" aria-expanded={isOpen}
        className="flex min-h-[54px] w-full items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-left text-[var(--color-text-h)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      >
        <span className="grid size-[40px] shrink-0 place-items-center rounded-lg bg-[var(--color-utility-bg)] text-2xl" aria-hidden="true">{value}</span>
        <span className="min-w-0 flex-1 text-sm font-semibold">아이콘 변경</span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          className="mt-2 w-full max-w-md rounded-xl bg-[var(--color-bg)] p-3 border border-[var(--color-border)]"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-[var(--color-text-h)]">아이콘 선택</h3>
            <button
              type="button"
              onClick={() => { setIsOpen(false); buttonRef.current?.focus(); }}
              aria-label="아이콘 선택 닫기" className="grid size-[44px] place-items-center rounded-md text-[var(--color-text)] hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6 max-h-[240px] overflow-y-auto overscroll-contain">
            {ICON_OPTIONS.map((icon) => (
              <button
                key={icon}
                type="button"
                onClick={() => {
                  onChange(icon);
                  setIsOpen(false);
                  buttonRef.current?.focus();
                }}
                aria-label={icon} aria-pressed={value === icon}
                className={`grid min-h-[44px] place-items-center rounded-lg text-2xl transition focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${
                  value === icon
                    ? "bg-[var(--color-accent-bg)] ring-2 ring-[var(--color-accent)]"
                    : "bg-[var(--color-code-bg)] hover:bg-[var(--color-border)]"
                }`}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default IconPicker;