import { useRef, useCallback } from "react";
import { Star, KeyRound, AtSign, Plus, Check } from "lucide-react";
import type { Account } from "@/models/account";
import { useVirtualizedList } from "@/hooks/useVirtualizedList";
import { AccountAvatar } from "@/components/AccountAvatar";
import Button from "@/components/Button";

const EMAIL_FIELD_LABELS = ["email", "이메일", "아이디/이메일"];

function findEmailField<T extends { label: string }>(fields: T[]): T | undefined {
  return fields.find((field) => EMAIL_FIELD_LABELS.includes(field.label.toLowerCase()));
}

interface VirtualizedAccountListProps {
  accounts: Account[];
  onAccountClick: (account: Account) => void;
  onCopyPassword: (target: string, value: string) => void;
  onCopyEmail: (target: string, value: string) => void;
  isCopied: (target: string) => boolean;
  showBigAddButton: boolean;
  addButtonRef: React.RefObject<HTMLButtonElement | null>;
  onAddClick: () => void;
}

export function VirtualizedAccountList({
  accounts,
  onAccountClick,
  onCopyPassword,
  onCopyEmail,
  isCopied,
  showBigAddButton,
  addButtonRef,
  onAddClick,
}: VirtualizedAccountListProps) {
  const focusedIndexRef = useRef<number>(-1);

  const { virtualizer, parentRef, scrollToIndex } = useVirtualizedList({
    items: accounts,
    estimateSize: 100,
    overscan: 5,
    getItemKey: (account) => String(account.id),
  });

  const virtualItems = virtualizer.getVirtualItems();

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent, index: number) => {
      const account = accounts[index];
      if (!account) return;

      switch (event.key) {
        case "Enter":
        case " ":
          event.preventDefault();
          onAccountClick(account);
          break;
        case "ArrowDown":
          event.preventDefault();
          if (index < accounts.length - 1) {
            focusedIndexRef.current = index + 1;
            scrollToIndex(index + 1, { align: "auto" });
          }
          break;
        case "ArrowUp":
          event.preventDefault();
          if (index > 0) {
            focusedIndexRef.current = index - 1;
            scrollToIndex(index - 1, { align: "auto" });
          }
          break;
      }
    },
    [accounts, onAccountClick, scrollToIndex]
  );

  const copyLabel = useCallback(
    (target: string, Icon: typeof KeyRound) =>
      isCopied(target) ? (
        <>
          <Check size={14} strokeWidth={2} />
          복사됨
        </>
      ) : (
        <Icon size={16} strokeWidth={2} />
      ),
    [isCopied]
  );

  if (accounts.length === 0) {
    return null;
  }

  const totalSize = virtualizer.getTotalSize();

  return (
    <div
      ref={parentRef}
      data-testid="account-list-scroll-area"
      className="relative"
      style={{ height: "100%", overflow: "auto", width: "100%" }}
      role="list"
      aria-label="계정 목록"
    >
      <div
        className="grid gap-3"
        style={{
          height: `${totalSize}px`,
          position: "relative",
          width: "100%",
        }}
      >
        {/* eslint-disable-next-line react-hooks/refs -- virtualItems는 TanStack Virtual이 관리하는 ref 기반 값 */}
        {virtualItems.map((virtualRow) => {
          const account = accounts[virtualRow.index];
          if (!account) return null;

          const isFocused = focusedIndexRef.current === virtualRow.index;

          return (
            <article
              key={String(account.id)}
              role="listitem"
              tabIndex={0}
              aria-setsize={accounts.length}
              aria-posinset={virtualRow.index + 1}
              onClick={() => onAccountClick(account)}
              onKeyDown={(e) => handleKeyDown(e, virtualRow.index)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3 shadow-sm transition hover:shadow-md ${
                isFocused ? "ring-2 ring-[var(--color-accent)]" : ""
              }`}
              data-testid={`account-row-${account.id}`}
              style={{
                position: "absolute",
                top: `${virtualRow.start}px`,
                left: 0,
                right: 0,
                height: `${virtualRow.size}px`,
              }}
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
                  <p
                    className="truncate text-sm font-semibold text-[var(--color-text-h)]"
                    data-testid="account-title"
                  >
                    {account.title}
                  </p>
                  <p className="truncate text-sm text-[var(--color-text)]">
                    {findEmailField(account.fields)?.value ?? "No email"}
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
                      (field) => field.type === "password"
                    );
                    if (passwordField) {
                      onCopyPassword(`${account.id}:password`, passwordField.value);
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
                      onCopyEmail(`${account.id}:email`, emailField.value);
                    }
                  }}
                  className="!rounded-full !bg-[var(--color-accent-bg)] !px-3 !py-2 !text-[11px] !uppercase !tracking-chip !text-[var(--color-accent)] hover:!bg-[var(--color-accent-bg)]/80"
                  label={copyLabel(`${account.id}:email`, AtSign)}
                  aria-label="이메일 복사"
                  data-copied={isCopied(`${account.id}:email`) ? "true" : undefined}
                />
              </div>
            </article>
          );
        })}

        {showBigAddButton && (
          <button
            ref={addButtonRef}
            type="button"
            onClick={onAddClick}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] py-5 text-sm font-semibold text-[var(--color-accent)] transition hover:bg-[var(--color-accent-bg)]/70"
            data-testid="add-account-inline"
            style={{
              position: "absolute",
              top: `${totalSize - 80}px`,
              left: 0,
              right: 0,
              height: "80px",
            }}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            계정 추가
          </button>
        )}
      </div>
    </div>
  );
}

export default VirtualizedAccountList;