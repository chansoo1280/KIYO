import { useState, useCallback } from "react";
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
      addTag(inputValue);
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

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text");
    const parts = text.split(",");
    const newTags = parts.map((p) => p.trim()).filter(Boolean);
    const uniqueNewTags = newTags.filter((t) => !tags.includes(t));
    onChange([...tags, ...uniqueNewTags]);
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
        <label className="block text-sm font-medium text-[var(--color-text)] mb-1">
          {label}
        </label>
      )}
      <div className="flex flex-wrap gap-1.5 items-end">
        {tags.map((tag) => (
          <TagChip
            key={tag}
            label={tag}
            onRemove={() => removeTag(tag)}
            testId={`tag-chip-${tag}`}
          />
        ))}
        <input
          id={id}
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={handleBlur}
          placeholder="태그 입력 후 엔터"
          data-field-value={dataFieldValue ? "true" : undefined}
          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)] flex-1 min-w-[120px]"
        />
      </div>
      {visibleSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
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
