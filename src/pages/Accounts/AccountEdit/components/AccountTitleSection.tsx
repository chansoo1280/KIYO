import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { ChevronDown, Globe, Plus, X } from "lucide-react";
import type { WebsitePreset } from "@/models/websitePreset";
import PresetIcon from "@/components/PresetIcon";
import { Switch } from "@/components/Switch";
import { Input } from "@/components/inputs";
import { TagInput } from "@/components/inputs";
import { TagChip } from "@/components/TagChip";

interface AccountTitleSectionProps {
  title: string;
  onTitleChange: (title: string) => void;
  websiteUrl: string;
  onWebsiteUrlChange: (url: string) => void;
  domain: string;
  onWebsiteSelectorClick: () => void;
  selectedPreset: WebsitePreset | null;
  packageSourceName: string | null;
  onClearSelection: () => void;
  tags: string[];
  onTagsChange: (tags: string[]) => void;
  tagSuggestions: string[];
  packageName: string;
  onPackageNameChange: (name: string) => void;
  autofillEnabled: boolean;
  onAutofillEnabledChange: (enabled: boolean) => void;
  showAutofillSyncHint: boolean;
}

export function AccountTitleSection({
  title,
  onTitleChange,
  websiteUrl,
  onWebsiteUrlChange,
  domain,
  onWebsiteSelectorClick,
  selectedPreset,
  packageSourceName,
  onClearSelection,
  tags,
  onTagsChange,
  tagSuggestions,
  packageName,
  onPackageNameChange,
  autofillEnabled,
  onAutofillEnabledChange,
  showAutofillSyncHint,
}: AccountTitleSectionProps) {
  const isIOS = Capacitor.getPlatform() === "ios";
  const [expanded, setExpanded] = useState(false);
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const addTagRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (tagsExpanded) document.getElementById("account-tag")?.focus(); }, [tagsExpanded]);
  return (
    <>
      <Input
        label="제목"
        id="account-title"
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        data-field-value="true"
        className="min-h-[40px]"
      />

      <section aria-label="태그">
        {tagsExpanded ? (
          <>
            <TagInput tags={tags} onChange={onTagsChange} suggestions={tagSuggestions} id="account-tag" dataFieldValue />
            <button type="button" onClick={() => { setTagsExpanded(false); requestAnimationFrame(() => addTagRef.current?.focus()); }}
              className="mt-1 flex min-h-[36px] items-center gap-1 rounded-md px-1 text-xs text-[var(--color-text-muted)]"
              aria-label="태그 입력 닫기">
              <X size={14} aria-hidden="true" /> 입력 닫기
            </button>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-[var(--color-text)]">태그</p>
            <div className="mt-1 flex min-h-[36px] flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5 [&>span]:min-h-[36px] [&>span]:rounded-lg [&>span>button]:min-h-[26px] [&>span>button]:min-w-[26px]" data-testid="tag-input-chips">
                {tags.map((tag) => <TagChip key={tag} label={tag} onRemove={() => onTagsChange(tags.filter((item) => item !== tag))} testId={"tag-chip-" + tag} />)}
              </div>
              <button type="button" ref={addTagRef} onClick={() => setTagsExpanded(true)}
                className="flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--color-accent-second)]/50 px-2 text-sm font-semibold text-[var(--color-accent-second)] hover:bg-[var(--color-accent-second-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent-second)]"
                aria-label="태그 추가"><Plus size={15} aria-hidden="true" /> 추가</button>
            </div>
          </>
        )}
      </section>
      <section className="rounded-xl border border-[var(--color-border)]">
        <button
          type="button"
          className="flex min-h-[60px] w-full items-center gap-3 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
          aria-expanded={expanded}
          aria-controls="autofill-edit-settings"
          onClick={() => setExpanded(!expanded)}
        >
          <Globe size={18} className="shrink-0 text-[var(--color-text)]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold leading-snug text-[var(--color-text-h)]">자동완성 설정</span>
            <span className="block text-xs text-[var(--color-text-muted)]">
              {autofillEnabled ? "켜짐" : "꺼짐"} · 웹사이트 URL{!isIOS && " / Android 패키지명"}
            </span>
          </span>
          <ChevronDown size={16} className={expanded ? "shrink-0 rotate-180 text-[var(--color-text-muted)]" : "shrink-0 text-[var(--color-text-muted)]"} aria-hidden="true" />
        </button>
        {expanded && (
          <div id="autofill-edit-settings" className="space-y-3 border-t border-[var(--color-border)] px-3 pb-3 pt-1">
            <div className="flex items-center justify-between mt-2">
              <div>
                <p className="text-sm font-medium text-[var(--color-text)]">자동완성 사용</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  끄면 이 계정은 자동완성 후보에 나오지 않습니다
                </p>
              </div>
              <Switch
                label="자동완성 사용"
                checked={autofillEnabled}
                onChange={onAutofillEnabledChange}
              />
            </div>
            {showAutofillSyncHint && !isIOS && (
              <p className="mt-1 text-left text-xs text-[var(--color-text-muted)]">
                저장한 뒤 설정 &gt; 비밀번호 자동완성에서 '동기화'를 눌러야 자동완성에 반영됩니다
              </p>
            )}

            {autofillEnabled && (
              <>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={onWebsiteSelectorClick}
                    className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-code-bg)] px-4 py-3 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-border)] transition-colors flex items-center justify-between"
                  >
                    <span>자주 쓰는 사이트에서 선택</span>
                    <svg className="w-5 h-5 text-[var(--color-text-muted)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                  {selectedPreset && (
                    <div className="mt-2 flex items-center gap-2 rounded-2xl border border-[var(--color-accent)]/30 bg-[var(--color-accent)]/5 px-3 py-2">
                      <PresetIcon preset={selectedPreset} size={20} className="flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[var(--color-text-h)] truncate">
                          {selectedPreset.name}
                        </p>
                        {domain && (
                          <p className="text-xs text-[var(--color-text-muted)] truncate">
                            <code className="text-[var(--color-accent)]">{domain}</code>
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={onClearSelection}
                        className="flex-shrink-0 w-6 h-6 rounded-md flex items-center justify-center text-[var(--color-text-muted)] hover:bg-[var(--color-border)] hover:text-[var(--color-text)] transition-colors"
                        aria-label="선택 취소"
                        title="선택 취소"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3 space-y-3">
                  <Input
                    label="웹사이트 URL (자동완성용)"
                    id="account-website-url"
                    value={websiteUrl}
                    onChange={(e) => onWebsiteUrlChange(e.target.value.trim())}
                    placeholder="https://www.example.com/login"
                    data-field-value="true"
                  />
                  {!isIOS && <Input
                    label="안드로이드 패키지명 (자동완성용)"
                    id="account-package-name"
                    value={packageName}
                    onChange={(e) => onPackageNameChange(e.target.value)}
                    placeholder="com.example.app, com.example.debug"
                    helperText={
                      packageSourceName
                        ? `${packageSourceName}에서 가져온 앱입니다. 다른 앱이면 고치거나 지워 주십시오.`
                        : "쉼표(,)로 구분하여 여러 개 입력 가능"
                    }
                    data-field-value="true"
                  />}
                </div>
              </>
            )}

          </div>
        )}
      </section>
    </>
  );
}