import { useState, useCallback, useId, useRef } from "react";
import { TagChip } from "@/components/TagChip";

interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
  label?: string;
  id?: string;
  dataFieldValue?: boolean;
}

export function TagInput({
  tags,
  onChange,
  suggestions,
  label = "태그",
  id,
  dataFieldValue,
}: TagInputProps) {
  const [inputValue, setInputValue] = useState("");
  const enterDuringComposition = useRef(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const addTag = useCallback(
    (tag: string) => {
      const trimmed = tag.trim();
      if (!trimmed || tags.includes(trimmed)) return;
      onChange([...tags, trimmed]);
    },
    [tags, onChange],
  );

  const removeTag = useCallback(
    (tagToRemove: string) => {
      onChange(tags.filter((t) => t !== tagToRemove));
    },
    [tags, onChange],
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.nativeEvent.isComposing) {
        enterDuringComposition.current = true;
        return;
      }
      addTag(e.currentTarget.value);
      setInputValue("");
    } else if (e.key === ",") {
      e.preventDefault();
      addTag(inputValue);
      setInputValue("");
    } else if (e.key === "Backspace" && inputValue === "") {
      e.preventDefault();
      onChange(tags.slice(0, -1));
    }
  };

  const handleCompositionEnd = (e: React.CompositionEvent<HTMLInputElement>) => {
    if (!enterDuringComposition.current) return;
    enterDuringComposition.current = false;
    addTag(e.currentTarget.value);
    setInputValue("");
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!text.includes(",")) return;
    e.preventDefault();
    const merged = [...tags];
    for (const part of `${inputValue}${text}`.split(",")) {
      const trimmed = part.trim();
      if (trimmed && !merged.includes(trimmed)) merged.push(trimmed);
    }
    if (merged.length !== tags.length) onChange(merged);
    setInputValue("");
  };

  const handleBlur = () => {
    if (inputValue.trim()) {
      addTag(inputValue);
      setInputValue("");
    }
  };

  const handleSuggestionClick = (tag: string) => {
    addTag(tag);
    setInputValue("");
  };

  const visibleSuggestions = suggestions
    .filter((s) => !tags.includes(s))
    .filter((s) => {
      if (!inputValue.trim()) return true;
      return s.toLowerCase().startsWith(inputValue.trim().toLowerCase());
    })
    .slice(0, 8);

  return (
    <div className="mt-2">
      {label && (
        <label htmlFor={inputId} className="block text-left text-sm font-medium text-[var(--color-text)] mb-1">
          {label}
        </label>
      )}
      <input
        id={inputId}
        value={inputValue}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onCompositionEnd={handleCompositionEnd}
        onPaste={handlePaste}
        onBlur={handleBlur}
        enterKeyHint="enter"
        placeholder="태그 입력 후 엔터"
        data-field-value={dataFieldValue ? "true" : undefined}
        className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)] w-full"
      />
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5" data-testid="tag-input-chips">
          {tags.map((tag) => (
            <TagChip
              key={tag}
              label={tag}
              onRemove={() => removeTag(tag)}
              testId={`tag-chip-${tag}`}
            />
          ))}
        </div>
      )}
      {visibleSuggestions.length > 0 && (
        <div
          className="flex flex-wrap gap-1.5 mt-1.5"
          onMouseDown={(e) => e.preventDefault()}
        >
          {visibleSuggestions.map((tag) => (
            <TagChip
              key={`suggest-${tag}`}
              label={tag}
              onClick={() => handleSuggestionClick(tag)}
              aria-label={`태그 추가: ${tag}`}
              testId={`tag-suggest-${tag}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default TagInput;
