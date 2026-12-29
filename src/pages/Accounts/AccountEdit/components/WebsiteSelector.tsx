import { useState, useCallback, useMemo } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import PresetIcon from "@/components/PresetIcon";
import type { WebsitePreset } from "@/models/websitePreset";
import { searchPresets, getPresetsByCategory } from "@/constants/websitePresets";

interface WebsiteSelectorProps {
  open: boolean;
  onClose: () => void;
  onSelect: (preset: WebsitePreset) => void;
  onClear: () => void;
  currentPreset?: WebsitePreset | null;
  currentTitle?: string;
  currentWebsiteUrl?: string;
}

const WebsiteSelector = ({
  open,
  onClose,
  onSelect,
  onClear,
  currentPreset = null,
  currentTitle = "",
  currentWebsiteUrl = "",
}: WebsiteSelectorProps) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPreset, setSelectedPreset] = useState<WebsitePreset | null>(currentPreset);

  const presetsByCategory = useMemo(() => getPresetsByCategory(), []);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchPresets(searchQuery);
  }, [searchQuery]);

  const recommendation = useMemo(() => {
    if (!currentTitle.trim() || currentWebsiteUrl) {
      return { show: false, preset: null as WebsitePreset | null };
    }

    const results = searchPresets(currentTitle);
    if (results.length > 0) {
      return { show: true, preset: results[0] };
    }
    return { show: false, preset: null as WebsitePreset | null };
  }, [currentTitle, currentWebsiteUrl]);

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
    setSelectedPreset(null);
  }, []);

  const handlePresetSelect = useCallback((preset: WebsitePreset) => {
    setSelectedPreset((current) => (current?.id === preset.id ? null : preset));
  }, []);

  const handleApplyRecommendation = useCallback(
    (onSelect: (preset: WebsitePreset) => void, onClose: () => void) => {
      if (recommendation.preset) {
        onSelect(recommendation.preset);
        onClose();
      }
    },
    [recommendation.preset],
  );

  const handleSearchResultSelect = useCallback(
    (preset: WebsitePreset, onSelect: (preset: WebsitePreset) => void, onClose: () => void) => {
      onSelect(preset);
      onClose();
    },
    [],
  );

  const handleCloseWithoutSelect = useCallback(() => {
    if (currentPreset) {
      onClear();
    }
  }, [currentPreset, onClear]);

  const handleConfirm = useCallback(async (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedPreset) {
      await onSelect(selectedPreset);
      onClose();
    } else {
      onClear();
      onClose();
    }
  }, [selectedPreset, onSelect, onClear, onClose]);

  const categoryLabels: Record<string, string> = {
    email: "📧 이메일",
    social: "💬 소셜",
    development: "💻 개발",
    entertainment: "🎮 엔터테인먼트",
    gaming: "🎮 게임",
    shopping: "🛒 쇼핑",
    storage: "☁️ 스토리지",
    other: "📦 기타",
  };

  return (
    <FormDialog
      open={open}
      title="사이트 선택"
      description="자주 사용하는 사이트를 선택하면 URL과 도메인이 자동으로 입력됩니다."
      onClose={() => {
        handleCloseWithoutSelect();
        onClose();
      }}
      onSubmit={handleConfirm}
      submitLabel="선택 완료"
      disabled={false}
    >
      <div className="mt-3 max-h-[54svh] space-y-4 overflow-y-auto overscroll-contain text-left">
        <div>
          <label htmlFor="website-selector-search" className="sr-only">사이트 검색</label>
          <div className="relative">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--color-text-muted)]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              id="website-selector-search"
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="사이트 검색 (예: 구글, 네이버, github...)"
              className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] pl-10 pr-3 py-2 text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)]"
              autoFocus
            />
          </div>
        </div>

        {recommendation.show && recommendation.preset && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--color-text-muted)]">
              추천 사이트
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              제목 "{currentTitle}"을(를) 기반으로 추천합니다.
            </p>
            <div className="rounded-lg bg-[var(--color-utility-bg)] p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <PresetIcon preset={recommendation.preset} size={32} className="flex-shrink-0 mt-1" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[var(--color-text-h)] truncate">{recommendation.preset.name}</p>
                    <p className="mt-1 text-sm text-[var(--color-text-muted)] truncate">{recommendation.preset.domain}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleApplyRecommendation(onSelect, onClose)}
                  className="min-h-[44px] shrink-0 rounded-md bg-[var(--color-action)] px-3 text-sm font-semibold text-white transition-colors hover:opacity-90"
                >
                  적용
                </button>
              </div>
            </div>
          </div>
        )}

        {searchQuery.trim() && searchResults.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--color-text-muted)]">
              검색 결과 ({searchResults.length}개)
            </h3>
            <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
              {searchResults.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSearchResultSelect(preset, onSelect, onClose)}
                  className="w-full min-h-[64px] px-3 py-2 text-left transition-colors hover:bg-[var(--color-utility-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                >
                  <div className="flex items-center gap-3">
                    <PresetIcon preset={preset} size={28} className="flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[var(--color-text-h)] truncate">{preset.name}</p>
                      <p className="mt-1 text-sm text-[var(--color-text-muted)] truncate">{preset.domain}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {!searchQuery.trim() && (
          <div className="space-y-4">
            {Object.entries(presetsByCategory).map(([category, presets]) => {
              const filteredPresets = presets.filter((preset) => {
                if (!searchQuery.trim()) return true;
                const normalizedQuery = searchQuery.toLowerCase().trim().replace(/\s+/g, "");
                const normalizedName = preset.name.toLowerCase().replace(/\s+/g, "");
                if (normalizedName.includes(normalizedQuery)) return true;
                return preset.aliases.some((alias) =>
                  alias.toLowerCase().replace(/\s+/g, "").includes(normalizedQuery)
                );
              });

              if (filteredPresets.length === 0) return null;

              return (
                <div key={category} className="space-y-2">
                  <h3 className="text-sm font-semibold text-[var(--color-text-muted)]">
                    {categoryLabels[category] || category}
                  </h3>
                  <div className="divide-y divide-[var(--color-border)] overflow-hidden rounded-xl border border-[var(--color-border)]">
                    {filteredPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handlePresetSelect(preset)}
                        aria-pressed={selectedPreset?.id === preset.id}
                        className={`w-full min-h-[64px] p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${
                          selectedPreset?.id === preset.id
                            ? "bg-[var(--color-accent-bg)]"
                            : "hover:bg-[var(--color-utility-bg)]"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <PresetIcon preset={preset} size={28} className="flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-[var(--color-text-h)] truncate">{preset.name}</p>
                            <p className="mt-1 text-sm text-[var(--color-text-muted)] truncate">{preset.domain}</p>
                          </div>
                          {selectedPreset?.id === preset.id && (
                            <svg
                              className="flex-shrink-0 w-5 h-5 text-[var(--color-accent)]"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                              aria-hidden="true"
                            >
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {searchQuery.trim() && searchResults.length === 0 && (
          <div className="py-6 text-center text-[var(--color-text)]">
            <p className="text-sm">검색 결과가 없습니다.</p>
            <p className="text-xs mt-1">직접 URL을 입력하거나 다른 키워드로 검색해보세요.</p>
          </div>
        )}

        {!searchQuery.trim() && (
          <div>
            <p className="text-left text-xs text-[var(--color-text)]">
              원하는 사이트가 없으신가요? 아래 URL 입력란에 직접 입력하실 수 있습니다.
            </p>
          </div>
        )}
      </div>
    </FormDialog>
  );
};

export default WebsiteSelector;
