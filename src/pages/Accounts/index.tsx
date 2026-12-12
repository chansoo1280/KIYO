import { useState, useMemo, useEffect, useRef } from "react";
import { Search, ArrowUp, ArrowDown, ArrowUpDown, Star, Plus, Check, KeyRound, AtSign, RotateCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Account } from "@/models/account";
import { useAccountStore } from "@/store/accountStore";
import BottomTabs from "@/components/BottomTabs";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { AppLogo } from "@/components/AppLogo";
import { useSessionStore } from "@/store/sessionStore";
import TemplatePicker from "./components/TemplatePicker";
import { CLIPBOARD_CLEAR_SECONDS, useClipboard } from "@/hooks/useClipboard";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { Spinner } from "@/components/feedback/Spinner";
import Button from "@/components/Button";
import { TagChip } from "@/components/TagChip";
import { useSettingsStore } from "@/store/settingsStore";
import { AutoBackupNotice } from "@/components/AutoBackupNotice";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { AccountAvatar } from "@/components/AccountAvatar";
import { VirtualizedAccountList } from "./components/VirtualizedAccountList";
import { useVirtualizedListFlag } from "@/hooks/useVirtualizedListFlag";
import { useWebVitalsCollection } from "@/hooks/useWebVitals";

const EMAIL_FIELD_LABELS = ["email", "이메일", "아이디/이메일"];

function findEmailField<T extends { label: string }>(fields: T[]): T | undefined {
  return fields.find((field) => EMAIL_FIELD_LABELS.includes(field.label.toLowerCase()));
}

const AccountList = () => {
  const navigate = useNavigate();
  const accounts = useAccountStore((state) => state.accounts);
  const syncStatus = useAccountStore((state) => state.syncStatus);
  const syncError = useAccountStore((state) => state.syncError);
  const retrySave = useAccountStore((state) => state.retrySave);
  const autoBackupStatus = useAutoBackupStatusStore((state) => state.status);
  const initialized = useSessionStore((state) => state.initialized);
  const activeFileName = useSessionStore((state) => state.activeFileName);
  const headerTitle = activeFileName ? activeFileName.replace(/\.json$/i, "") : "My accounts";
  const autoBackupEnabled = useSettingsStore(
    (state) => state.autoBackupEnabled,
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc" | null>(null);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [addButtonVisible, setAddButtonVisible] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const useVirtualized = useVirtualizedListFlag();

  // Collect web vitals for A/B testing
  useWebVitalsCollection();

  useFileAuthGuard();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 200);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAccountClick = (account: Account) => {
    navigate(`/accounts/${account.id}`);
  };

  const availableTags = useMemo(() => {
    const filteredByTags =
      selectedTags.length === 0
        ? accounts
        : accounts.filter((account) =>
            selectedTags.every((tag) => account.tags.includes(tag)),
          );

    const tagSet = new Set<string>();
    filteredByTags.forEach((account) => {
      account.tags.forEach((tag) => tagSet.add(tag));
    });

    const tags = Array.from(tagSet);
    return tags.sort((a, b) => {
      const aSelected = selectedTags.includes(a);
      const bSelected = selectedTags.includes(b);

      if (aSelected && !bSelected) return -1;
      if (!aSelected && bSelected) return 1;
      return a.localeCompare(b);
    });
  }, [accounts, selectedTags]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const filteredAccounts = useMemo(() => {
    const filtered = accounts.filter((account) => {
      const tagMatch =
        selectedTags.length === 0 ||
        selectedTags.every((tag) => account.tags.includes(tag));

      const searchMatch =
        !searchQuery.trim() ||
        account.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        findEmailField(account.fields)
          ?.value.toLowerCase()
          .includes(searchQuery.toLowerCase());

      return tagMatch && searchMatch;
    });

    return filtered.sort((a, b) => {
      if (a.favorite && !b.favorite) return -1;
      if (!a.favorite && b.favorite) return 1;

      if (sortOrder === "asc") {
        return a.title.localeCompare(b.title);
      } else if (sortOrder === "desc") {
        return b.title.localeCompare(a.title);
      }

      return 0;
    });
  }, [accounts, selectedTags, searchQuery, sortOrder]);

  const showBigAddButton = initialized && filteredAccounts.length > 0;
  useEffect(() => {
    const target = addButtonRef.current;
    if (!showBigAddButton || !target || typeof IntersectionObserver === "undefined") {
      setAddButtonVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setAddButtonVisible(entry.isIntersecting);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [showBigAddButton]);

  const { copy, copied } = useClipboard();
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const copyField = async (target: string, value: string) => {
    if (await copy(value)) setCopiedTarget(target);
  };
  const isCopied = (target: string) => copied && copiedTarget === target;
  const copyLabel = (target: string, Icon: typeof KeyRound) =>
    isCopied(target) ? (
      <>
        <Check size={14} strokeWidth={2} />
        복사됨
      </>
    ) : (
      <Icon size={16} strokeWidth={2} />
    );

  if (!initialized) {
    return (
      <PageShell maxWidth="xl" withBottomTabs>
        <PageHeader title={headerTitle} titleTestId="accounts-header-title" />
        <div
          className="flex flex-col items-center justify-center gap-3 py-16"
          data-testid="accounts-loading"
        >
          <Spinner size="lg" label="계정을 불러오는 중..." />
          <p className="text-sm text-[var(--color-text-muted)]">
            계정을 불러오는 중...
          </p>
        </div>
        <BottomTabs />
      </PageShell>
    );
  }

  // Virtualized list for large datasets
  if (useVirtualized && filteredAccounts.length > 50) {
    return (
      <PageShell maxWidth="xl" withBottomTabs fill>
        <PageHeader
          title={headerTitle}
          titleTestId="accounts-header-title"
          titleVariant="tag"
          leftActions={<AppLogo />}
          actions={
            <>
              <span className="relative">
                {autoBackupEnabled && syncStatus === "synced" && autoBackupStatus === "ok" && (
                  <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-[10px] leading-none text-[var(--color-success)]">
                    자동 백업됨
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (showSearch) {
                      setSearchQuery("");
                    }
                    setShowSearch(!showSearch);
                  }}
                  className={`!h-11 !w-11 !rounded-full !p-0 !text-lg !text-[var(--color-accent-second)] hover:!bg-[var(--color-accent-second-bg)] ${showSearch ? "!bg-[var(--color-accent-second-bg)]" : ""}`}
                  label={<Search className="h-5 w-5" />}
                  aria-label="Search"
                />
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSortOrder((prev) => {
                    if (prev === null) return "asc";
                    if (prev === "asc") return "desc";
                    return null;
                  });
                }}
                className={`!h-11 !w-11 !rounded-full !p-0 !text-lg !text-[var(--color-accent-second)] hover:!bg-[var(--color-accent-second-bg)] ${sortOrder ? "!bg-[var(--color-accent-second-bg)]" : ""}`}
                label={
                  sortOrder === "asc" ? (
                    <ArrowUp className="h-5 w-5" />
                  ) : sortOrder === "desc" ? (
                    <ArrowDown className="h-5 w-5" />
                  ) : (
                    <ArrowUpDown className="h-5 w-5" />
                  )
                }
                aria-label="Sort"
              />
            </>
          }
        />

        <AutoBackupNotice />

        {autoBackupEnabled && syncStatus === "syncing" && (
          <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)] mb-2">
            <Spinner size="sm" /> 자동 백업 중…
          </div>
        )}
        {autoBackupEnabled && syncStatus === "failed" && (
          <div className="flex items-center gap-2 text-xs text-[var(--color-error)] mb-2">
            자동 백업 실패: {syncError}
            <Button size="sm" variant="ghost" label={<RotateCw className="h-5 w-5" />} aria-label="다시 시도" onClick={() => void retrySave()} />
          </div>
        )}

        {showSearch && (
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="제목이나 이메일로 검색..."
              className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-code-bg)] px-4 py-3 pr-10 text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)]"
              autoFocus
            />
            {searchQuery && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSearchQuery("")}
                className="!absolute !right-3 !top-1/2 !-translate-y-1/2 !text-[var(--color-text)] hover:!text-[var(--color-text-h)]"
                label="✕"
                aria-label="Clear search"
              />
            )}
          </div>
        )}

        {availableTags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {availableTags.map((tag) => (
              <TagChip
                key={tag}
                label={tag}
                onClick={() => toggleTag(tag)}
                selected={selectedTags.includes(tag)}
                testId={`tag-filter-${tag}`}
              />
            ))}
          </div>
        )}

        <span role="status" className="sr-only">
          {copied ? `복사했습니다. ${CLIPBOARD_CLEAR_SECONDS}초 뒤 클립보드에서 지워집니다.` : ""}
        </span>

        <div className="min-h-0 flex-1">
          <VirtualizedAccountList
            accounts={filteredAccounts}
            onAccountClick={handleAccountClick}
            onCopyPassword={copyField}
            onCopyEmail={copyField}
            isCopied={isCopied}
            showBigAddButton={showBigAddButton}
            addButtonRef={addButtonRef}
            onAddClick={() => setShowTemplatePicker(true)}
          />
        </div>

        <div className="fixed right-5 bottom-32 z-20 flex flex-col gap-3">
          {accounts.length > 0 && !addButtonVisible && (
            <Button
              type="button"
              variant="primary"
              onClick={() => setShowTemplatePicker(true)}
              className="!h-14 !w-14 !rounded-full !bg-[var(--color-accent)] !text-white !shadow-md hover:!bg-[var(--color-accent)]/80"
              label={<Plus className="h-6 w-6" />}
              aria-label="Add account"
            />
          )}
          {scrolled && (
            <Button
              type="button"
              variant="ghost"
              onClick={scrollToTop}
              className="!h-14 !w-14 !rounded-full !bg-[var(--color-bg)] !text-xl !shadow-md hover:!bg-[var(--color-code-bg)]"
              label={<ArrowUp className="h-6 w-6" />}
              aria-label="Scroll to top"
            />
          )}
        </div>

        {showTemplatePicker && (
          <TemplatePicker
            open={showTemplatePicker}
            onClose={() => setShowTemplatePicker(false)}
          />
        )}

        <BottomTabs />
      </PageShell>
    );
  }

  // Non-virtualized list (original behavior)
  return (
    <PageShell maxWidth="xl" withBottomTabs>
      <PageHeader
        title={headerTitle}
        titleTestId="accounts-header-title"
        titleVariant="tag"
        leftActions={<AppLogo />}
        actions={
          <>
            <span className="relative">
              {autoBackupEnabled && syncStatus === "synced" && autoBackupStatus === "ok" && (
                <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-[10px] leading-none text-[var(--color-success)]">
                  자동 백업됨
                </span>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (showSearch) {
                    setSearchQuery("");
                  }
                  setShowSearch(!showSearch);
                }}
                className={`!h-11 !w-11 !rounded-full !p-0 !text-lg !text-[var(--color-accent-second)] hover:!bg-[var(--color-accent-second-bg)] ${showSearch ? "!bg-[var(--color-accent-second-bg)]" : ""}`}
                label={<Search className="h-5 w-5" />}
                aria-label="Search"
              />
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setSortOrder((prev) => {
                  if (prev === null) return "asc";
                  if (prev === "asc") return "desc";
                  return null;
                });
              }}
              className={`!h-11 !w-11 !rounded-full !p-0 !text-lg !text-[var(--color-accent-second)] hover:!bg-[var(--color-accent-second-bg)] ${sortOrder ? "!bg-[var(--color-accent-second-bg)]" : ""}`}
              label={
                sortOrder === "asc" ? (
                  <ArrowUp className="h-5 w-5" />
                ) : sortOrder === "desc" ? (
                  <ArrowDown className="h-5 w-5" />
                ) : (
                  <ArrowUpDown className="h-5 w-5" />
                )
              }
              aria-label="Sort"
            />
          </>
        }
      />

      <AutoBackupNotice />

      {autoBackupEnabled && syncStatus === "syncing" && (
        <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)] mb-2">
          <Spinner size="sm" /> 자동 백업 중…
        </div>
      )}
      {autoBackupEnabled && syncStatus === "failed" && (
        <div className="flex items-center gap-2 text-xs text-[var(--color-error)] mb-2">
          자동 백업 실패: {syncError}
          <Button size="sm" variant="ghost" label={<RotateCw className="h-5 w-5" />} aria-label="다시 시도" onClick={() => void retrySave()} />
        </div>
      )}

      {showSearch && (
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="제목이나 이메일로 검색..."
            className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-code-bg)] px-4 py-3 pr-10 text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)]"
            autoFocus
          />
          {searchQuery && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSearchQuery("")}
              className="!absolute !right-3 !top-1/2 !-translate-y-1/2 !text-[var(--color-text)] hover:!text-[var(--color-text-h)]"
              label="✕"
              aria-label="Clear search"
            />
          )}
        </div>
      )}

      {availableTags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {availableTags.map((tag) => (
            <TagChip
              key={tag}
              label={tag}
              onClick={() => toggleTag(tag)}
              selected={selectedTags.includes(tag)}
              testId={`tag-filter-${tag}`}
            />
          ))}
        </div>
      )}

      <span role="status" className="sr-only">
        {copied ? `복사했습니다. ${CLIPBOARD_CLEAR_SECONDS}초 뒤 클립보드에서 지워집니다.` : ""}
      </span>

      {filteredAccounts.length > 0 ? (
        <div className="grid gap-3">
          {filteredAccounts.map((account) => (
            <article
              key={account.id}
              role="button"
              tabIndex={0}
              onClick={() => handleAccountClick(account)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleAccountClick(account);
                }
              }}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3 shadow-sm transition hover:shadow-md"
            >
              <div className="flex min-w-0 items-center gap-3">
                <AccountAvatar account={account}>
                  {account.favorite && (
                    <Star
                      role="img"
                      aria-label="즐겨찾기"
                      size={14}
                      fill="currentColor"
                      className="absolute -top-1.5 -left-1.5 text-[var(--color-warning)]"
                    />
                  )}
                </AccountAvatar>
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-semibold text-[var(--color-text-h)]" data-testid="account-title">
                    {account.title}
                  </p>
                  <p className="truncate text-sm text-[var(--color-text)]">
                    {account.fields.find(
                      (field) => {
                        const label = field.label.toLowerCase();
                        return label === "email" ||
                          label === "이메일" ||
                          label === "아이디/이메일";
                      },
                    )?.value ?? "No email"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={(event) => {
                  event.stopPropagation();
                  const passwordField = account.fields.find(
                    (field) => field.type === "password",
                  );
                  if (passwordField) {
                    void copyField(`${account.id}:password`, passwordField.value);
                  }
                }}
                className="!rounded-full !bg-[var(--color-accent-bg)] !px-3 !py-2 !text-[11px] !uppercase !tracking-chip !text-[var(--color-accent)] hover:!bg-[var(--color-accent-bg)]/80"
                label={copyLabel(`${account.id}:password`, KeyRound)}
                aria-label="비밀번호 복사"
                data-copied={isCopied(`${account.id}:password`) ? "true" : undefined}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={(event) => {
                  event.stopPropagation();
                  const emailField = findEmailField(account.fields);
                  if (emailField) {
                    void copyField(`${account.id}:email`, emailField.value);
                  }
                }}
                className="!rounded-full !bg-[var(--color-accent-bg)] !px-3 !py-2 !text-[11px] !uppercase !tracking-chip !text-[var(--color-accent)] hover:!bg-[var(--color-accent-bg)]/80"
                label={copyLabel(`${account.id}:email`, AtSign)}
                aria-label="이메일 복사"
                data-copied={isCopied(`${account.id}:email`) ? "true" : undefined}
              />
              </div>
            </article>
          ))}
          <button
            ref={addButtonRef}
            type="button"
            onClick={() => setShowTemplatePicker(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] py-5 text-sm font-semibold text-[var(--color-accent)] transition hover:bg-[var(--color-accent-bg)]/70"
            data-testid="add-account-inline"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            계정 추가
          </button>
        </div>
      ) : (
        <div className="flex min-h-[55svh] flex-col items-center justify-center gap-3 text-center">
          {searchQuery.trim() ? (
            <>
              <p className="text-[var(--color-text-muted)]">
                검색 결과가 없습니다.
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                다른 키워드로 검색해보세요.
              </p>
            </>
          ) : (
            <>
              <AppLogo size={64} />
              <p className="text-[var(--color-text-muted)]">
                계정이 없습니다.
              </p>
              <Button
                type="button"
                variant="primary"
                onClick={() => setShowTemplatePicker(true)}
                label="계정 추가"
              />
            </>
          )}
        </div>
      )}

      <div className="fixed right-5 bottom-32 z-20 flex flex-col gap-3">
        {accounts.length > 0 && !addButtonVisible && (
          <Button
            type="button"
            variant="primary"
            onClick={() => setShowTemplatePicker(true)}
            className="!h-14 !w-14 !rounded-full !bg-[var(--color-accent)] !text-white !shadow-md hover:!bg-[var(--color-accent)]/80"
            label={<Plus className="h-6 w-6" />}
            aria-label="Add account"
          />
        )}
        {scrolled && (
          <Button
            type="button"
            variant="ghost"
            onClick={scrollToTop}
            className="!h-14 !w-14 !rounded-full !bg-[var(--color-bg)] !text-xl !shadow-md hover:!bg-[var(--color-code-bg)]"
            label={<ArrowUp className="h-6 w-6" />}
            aria-label="Scroll to top"
          />
        )}
      </div>

      {showTemplatePicker && (
        <TemplatePicker
          open={showTemplatePicker}
          onClose={() => setShowTemplatePicker(false)}
        />
      )}

      <BottomTabs />
    </PageShell>
  );
};

export default AccountList;