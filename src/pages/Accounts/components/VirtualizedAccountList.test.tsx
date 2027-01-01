import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { VirtualizedAccountList } from "./VirtualizedAccountList";
import type { Account } from "@/models/account";
import type { FieldType } from "@/models/fieldTypes";

const VISIBLE_ROWS = 20;
const ROW_SIZE = 88;
const scrollToIndex = vi.fn();

vi.mock("@tanstack/react-virtual", () => ({
  useWindowVirtualizer: ({ count, getItemKey }: { count: number; getItemKey: (index: number) => string }) => ({
    getVirtualItems: () =>
      Array.from({ length: Math.min(count, VISIBLE_ROWS) }, (_, index) => ({
        index,
        key: getItemKey(index),
        start: index * ROW_SIZE,
        size: ROW_SIZE,
        end: (index + 1) * ROW_SIZE,
        lane: 0,
      })),
    getTotalSize: () => count * ROW_SIZE,
    options: { scrollMargin: 0 },
    scrollToIndex,
    measureElement: vi.fn(),
  }),
}));

const accounts: Account[] = Array.from({ length: 300 }, (_, i) => ({
  id: i + 1,
  templateId: "default",
  title: `Account ${i + 1}`,
  description: "",
  tags: ["work"],
  favorite: i === 0,
  fields: [
    { id: `f-${i}-1`, label: "이메일", type: "text" as FieldType, value: `user${i + 1}@example.com`, order: 0 },
    { id: `f-${i}-2`, label: "비밀번호", type: "password" as FieldType, value: `pw${i + 1}`, order: 1 },
  ],
  createdAt: 0,
  updatedAt: 0,
})) as Account[];

const onOpen = vi.fn();
const onCopy = vi.fn();

const renderList = () =>
  render(
    <VirtualizedAccountList accounts={accounts} onOpen={onOpen} onCopy={onCopy} isCopied={() => false} />,
  );

describe("VirtualizedAccountList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  });

  it("renders only the virtualizer window, not every account", () => {
    renderList();
    expect(screen.getAllByRole("listitem")).toHaveLength(VISIBLE_ROWS);
  });

  it("exposes list semantics with set size and position", () => {
    renderList();
    const items = screen.getAllByRole("listitem");
    expect(screen.getByRole("list", { name: "계정 목록" })).toBeInTheDocument();
    expect(items[0]).toHaveAttribute("aria-setsize", "300");
    expect(items[4]).toHaveAttribute("aria-posinset", "5");
  });

  it("sizes the flat list to the virtual total without subtracting an absent gap", () => {
    renderList();
    expect(screen.getByRole("list")).toHaveStyle({ height: `${300 * ROW_SIZE}px` });
  });

  it("opens an account on click, Enter, and Space", () => {
    renderList();
    const [first] = screen.getAllByRole("listitem");
    fireEvent.click(first);
    fireEvent.keyDown(first, { key: "Enter" });
    fireEvent.keyDown(first, { key: " " });
    expect(onOpen).toHaveBeenCalledTimes(3);
    expect(onOpen).toHaveBeenCalledWith(accounts[0]);
  });

  it("does not open the account when Enter is pressed on a copy button", () => {
    renderList();
    const [copyButton] = screen.getAllByRole("button", { name: "비밀번호 복사" });
    fireEvent.keyDown(copyButton, { key: "Enter" });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("copies password and email with per-account targets", () => {
    renderList();
    fireEvent.click(screen.getAllByRole("button", { name: "비밀번호 복사" })[1]);
    fireEvent.click(screen.getAllByRole("button", { name: "이메일 복사" })[1]);
    expect(onCopy).toHaveBeenNthCalledWith(1, "2:password", "pw2", true);
    expect(onCopy).toHaveBeenNthCalledWith(2, "2:email", "user2@example.com");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("moves focus to the next and previous row with arrow keys", () => {
    renderList();
    const items = screen.getAllByRole("listitem");
    items[0].focus();
    act(() => {
      fireEvent.keyDown(items[0], { key: "ArrowDown" });
    });
    expect(scrollToIndex).toHaveBeenCalledWith(1, { align: "auto" });
    expect(document.activeElement).toBe(items[1]);
    act(() => {
      fireEvent.keyDown(items[1], { key: "ArrowUp" });
    });
    expect(document.activeElement).toBe(items[0]);
  });

  it("stops at the list edges", () => {
    renderList();
    const items = screen.getAllByRole("listitem");
    fireEvent.keyDown(items[0], { key: "ArrowUp" });
    expect(scrollToIndex).not.toHaveBeenCalled();
  });

  it("jumps to the last account with End", () => {
    renderList();
    fireEvent.keyDown(screen.getAllByRole("listitem")[0], { key: "End" });
    expect(scrollToIndex).toHaveBeenCalledWith(299, { align: "auto" });
  });
});
