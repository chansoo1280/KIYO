import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import type { Account } from "@/models/account";
import { AccountRow } from "./AccountRow";

const ESTIMATED_ROW_HEIGHT = 64;
const ROW_GAP = 0;
const OVERSCAN = 5;

export const VIRTUALIZATION_THRESHOLD = 100;

interface VirtualizedAccountListProps {
  accounts: Account[];
  onOpen: (account: Account) => void;
  onCopy: (target: string, value: string, secret?: boolean) => void;
  isCopied: (target: string) => boolean;
}

export function VirtualizedAccountList({
  accounts,
  onOpen,
  onCopy,
  isCopied,
}: VirtualizedAccountListProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () => setScrollMargin(list.getBoundingClientRect().top + window.scrollY);
    update();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => requestAnimationFrame(update));
    observer?.observe(document.body);
    return () => observer?.disconnect();
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: accounts.length,
    estimateSize: () => ESTIMATED_ROW_HEIGHT + ROW_GAP,
    overscan: OVERSCAN,
    scrollMargin,
    useFlushSync: false,
    getItemKey: (index) => String(accounts[index].id),
  });

  const focusRow = useCallback(
    (index: number) => {
      const rowElement = () =>
        listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"] > article`);
      virtualizer.scrollToIndex(index, { align: "auto" });
      const row = rowElement();
      if (row) {
        row.focus({ preventScroll: true });
        return;
      }
      requestAnimationFrame(() => rowElement()?.focus({ preventScroll: true }));
    },
    [virtualizer],
  );

  const handleRowKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    const index = Number(event.currentTarget.parentElement?.dataset.index);
    const next =
      event.key === "ArrowDown" ? index + 1
      : event.key === "ArrowUp" ? index - 1
      : event.key === "Home" ? 0
      : event.key === "End" ? accounts.length - 1
      : null;
    if (next === null || next < 0 || next >= accounts.length) return;
    event.preventDefault();
    focusRow(next);
  }, [accounts.length, focusRow]);

  return (
    <div
      ref={listRef}
      role="list"
      aria-label="계정 목록"
      data-testid="account-list-scroll-area"
      className="relative w-full"
      style={{ height: Math.max(0, virtualizer.getTotalSize() - ROW_GAP) }}
    >
      {virtualizer.getVirtualItems().map((virtualRow) => {
        const account = accounts[virtualRow.index];
        return (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={virtualizer.measureElement}
            className="absolute top-0 left-0 w-full"
            style={{
              transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
              paddingBottom: ROW_GAP,
            }}
          >
            <AccountRow
              account={account}
              className={virtualRow.index === accounts.length - 1 ? "!border-b-0" : ""}
              role="listitem"
              aria-setsize={accounts.length}
              aria-posinset={virtualRow.index + 1}
              data-testid={`account-row-${account.id}`}
              onOpen={onOpen}
              onCopy={onCopy}
              isCopied={isCopied}
              onKeyDown={handleRowKeyDown}
            />
          </div>
        );
      })}
    </div>
  );
}
