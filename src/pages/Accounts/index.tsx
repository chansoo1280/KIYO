import { useState, useMemo, useEffect, useRef } from "react";
import { Search, ArrowUp, ArrowDown, ArrowUpDown, Plus } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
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
import { useSettingsStore } from "@/store/settingsStore";
import { AutoBackupNotice } from "@/components/AutoBackupNotice";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { AccountRow } from "./components/AccountRow";
import { VirtualizedAccountList, VIRTUALIZATION_THRESHOLD } from "./components/VirtualizedAccountList";
import type { VirtualizedAccountListHandle } from "./components/VirtualizedAccountList";
import { findEmailField } from "./findEmailField";
import { useVirtualizedListFlag } from "@/hooks/useVirtualizedListFlag";
import { BOTTOM_TABS_OCCLUSION_PX } from "@/constants/layout";
import { createAccountSheetState } from "./accountSheetNavigation";

const FULLY_VISIBLE_RATIO = 0.99;

const AccountList = ({ openAccountId }: { openAccountId?: number }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const accounts = useAccountStore((state) => state.accounts);
  const syncStatus = useAccountStore((state) => state.syncStatus);
  const autoBackupStatus = useAutoBackupStatusStore((state) => state.status);
  const initialized = useSessionStore((state) => state.initialized);
  const activeFileName = useSessionStore((state) => state.activeFileName);
  const headerTitle = "계정";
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
  const virtualizationEnabled = useVirtualizedListFlag();
  const virtualListRef = useRef<VirtualizedAccountListHandle | null>(null);
  const tappedAccountId = useRef<number | null>(null);
  const revealedAccountId = useRef<number | null>(null);
  const [filterCheckedId, setFilterCheckedId] = useState<number | undefined>(undefined);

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
    tappedAccountId.current = account.id;
    navigate(`/accounts/${account.id}`, { state: createAccountSheetState(activeFileName, location) });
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

  if (openAccountId !== filterCheckedId) {
    setFilterCheckedId(openAccountId);
    if (openAccountId !== undefined && !filteredAccounts.some((account) => account.id === openAccountId)) {
      setSelectedTags([]);
      setSearchQuery("");
    }
  }

  useEffect(() => {
    if (openAccountId === undefined) {
      tappedAccountId.current = null;
    } else {
      revealedAccountId.current = tappedAccountId.current === openAccountId ? null : openAccountId;
    }
    const accountId = revealedAccountId.current;
    if (accountId === null) return;
    const frame = requestAnimationFrame(() => {
      if (openAccountId === undefined) revealedAccountId.current = null;
      if (virtualListRef.current) {
        virtualListRef.current.reveal(accountId);
      } else {
        document.querySelector(`[data-account-row-id="${accountId}"]`)?.scrollIntoView?.({ block: "start" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [openAccountId]);

  const showBigAddButton = initialized && filteredAccounts.length > 0;
  useEffect(() => {
    const target = addButtonRef.current;
    if (!showBigAddButton || !target || typeof IntersectionObserver === "undefined") {
      setAddButtonVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setAddButtonVisible(
          entry.isIntersecting && entry.intersectionRatio >= FULLY_VISIBLE_RATIO,
        );
      },
      {
        rootMargin: `0px 0px -${BOTTOM_TABS_OCCLUSION_PX}px 0px`,
        threshold: [0, FULLY_VISIBLE_RATIO],
      },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [showBigAddButton]);

  const { copy, copied } = useClipboard();
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const copyField = async (target: string, value: string, secret = false) => {
    if (await copy(value, { secret })) setCopiedTarget(target);
  };
  const isCopied = (target: string) => copied && copiedTarget === target;

  if (!initialized) {
    return (
      <PageShell maxWidth="lg" withBottomTabs>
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

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title={headerTitle}
        titleTestId="accounts-header-title"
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
                className={`!h-[44px] !w-[44px] !rounded-lg !p-0 !text-lg !text-[var(--color-text)] hover:!bg-[var(--color-code-bg)] ${showSearch ? "!bg-[var(--color-code-bg)]" : ""}`}
                label={<Search className="h-5 w-5" />}
                aria-label="Search"
                aria-expanded={showSearch}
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
              className={`!min-h-[44px] !rounded-lg !border !border-[var(--color-border)] !px-2 !text-[var(--color-text)] hover:!bg-[var(--color-code-bg)] ${sortOrder ? "!bg-[var(--color-code-bg)]" : ""}`}
              label={
                <>{sortOrder === "asc" ? (
                  <ArrowUp className="h-5 w-5" />
                ) : sortOrder === "desc" ? (
                  <ArrowDown className="h-5 w-5" />
                ) : (
                  <ArrowUpDown className="h-5 w-5" />
                )}<span className="whitespace-nowrap text-xs">{sortOrder === "asc" ? "제목 오름차순" : sortOrder === "desc" ? "제목 내림차순" : "기본순"}</span></>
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
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              aria-pressed={selectedTags.includes(tag)}
              aria-label={`태그 필터: ${tag}`}
              data-testid={`tag-filter-${tag}`}
              className={`min-h-10 rounded-md border px-3 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[var(--color-accent-second)] ${selectedTags.includes(tag) ? "border-[var(--color-accent-second)] bg-[var(--color-accent-second)] text-[var(--color-bg)]" : "border-[var(--color-accent-second)]/50 text-[var(--color-accent-second)]"}`}
            >{tag}</button>
          ))}
        </div>
      )}

      <span role="status" className="sr-only">
        {copied ? `복사했습니다. ${CLIPBOARD_CLEAR_SECONDS}초 뒤 클립보드에서 지워집니다.` : ""}
      </span>

      {filteredAccounts.length > 0 ? (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0">
          <p className="mb-1 text-left text-xs text-[var(--color-text)]">계정 {filteredAccounts.length}개</p>
          {virtualizationEnabled && filteredAccounts.length > VIRTUALIZATION_THRESHOLD ? (
            <VirtualizedAccountList
              ref={virtualListRef}
              accounts={filteredAccounts}
              onOpen={handleAccountClick}
              onCopy={(target, value, secret) => void copyField(target, value, secret)}
              isCopied={isCopied}
            />
          ) : (
            filteredAccounts.map((account, index) => (
              <AccountRow
                key={account.id}
                account={account}
                className={index === filteredAccounts.length - 1 ? "!border-b-0" : ""}
                onOpen={handleAccountClick}
                onCopy={(target, value, secret) => void copyField(target, value, secret)}
                isCopied={isCopied}
              />
            ))
          )}
          <button
            ref={addButtonRef}
            type="button"
            onClick={() => setShowTemplatePicker(true)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] py-4 text-sm font-semibold text-[var(--color-accent)] transition hover:bg-[var(--color-accent-bg)]/70"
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
                data-guide="add-account"
                onClick={() => setShowTemplatePicker(true)}
                label="계정 추가"
              />
            </>
          )}
        </div>
      )}

      <div className="fixed right-5 bottom-32 z-20 flex flex-col gap-3">
        {filteredAccounts.length > 0 && !addButtonVisible && (
          <Button
            type="button"
            variant="primary"
            onClick={() => setShowTemplatePicker(true)}
            className="!h-14 !w-14 !rounded-full !bg-[var(--color-action)] !text-white !shadow-md hover:!bg-[var(--color-action)]/80"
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
