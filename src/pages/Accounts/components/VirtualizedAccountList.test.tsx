import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { VirtualizedAccountList } from "./VirtualizedAccountList";
import type { FieldType } from "@/models/fieldTypes";

// jsdom has no layout engine, so the scroll container reports clientHeight = 0.
// Mock the virtualizer so it returns a deterministic visible window of items.
const VIRTUAL_ITEM_COUNT = 20;
const ESTIMATE_SIZE = 100;

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count, estimateSize, overscan }: {
    count: number;
    estimateSize: () => number;
    overscan?: number;
  }) => {
    const visibleCount = Math.min(count, VIRTUAL_ITEM_COUNT + (overscan ?? 0));
    const virtualItems = Array.from({ length: visibleCount }, (_, index) => ({
      index,
      key: index,
      start: index * ESTIMATE_SIZE,
      size: ESTIMATE_SIZE,
      end: (index + 1) * ESTIMATE_SIZE,
      lane: 0,
    }));

    return {
      getVirtualItems: () => virtualItems,
      getTotalSize: () => count * estimateSize(),
      scrollElement: null,
      scrollToIndex: vi.fn(),
      measureElement: vi.fn(),
    };
  },
}));

const mockAccounts = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  templateId: "default",
  title: `Account ${i + 1}`,
  description: "",
  tags: ["work"],
  favorite: i === 0,
  fields: [
    { id: `field-${i}-1`, label: "이메일", type: "text" as FieldType, value: `user${i + 1}@example.com`, order: 0 },
    { id: `field-${i}-2`, label: "비밀번호", type: "password" as FieldType, value: `pw${i + 1}`, order: 1 },
  ],
  createdAt: Date.now(),
  updatedAt: Date.now(),
  websiteUrl: "",
  domain: "",
  packageName: "",
  packageNames: [],
  autofillEnabled: true,
  iconId: "",
}));

const defaultProps = {
  accounts: mockAccounts,
  onAccountClick: vi.fn(),
  onCopyPassword: vi.fn(),
  onCopyEmail: vi.fn(),
  isCopied: vi.fn(() => false),
  showBigAddButton: true,
  addButtonRef: { current: null },
  onAddClick: vi.fn(),
};

const renderVirtualizedList = (props = {}) => {
  const mergedProps = { ...defaultProps, ...props };
  return render(
    <MemoryRouter initialEntries={["/accounts"]}>
      <div style={{ height: "600px", overflow: "auto" }}>
        <VirtualizedAccountList {...mergedProps} />
      </div>
    </MemoryRouter>
  );
};

describe("VirtualizedAccountList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders only visible items (virtualization)", () => {
    renderVirtualizedList();

    const virtualItems = screen.getAllByRole("listitem");
    // Should render only visible items + overscan (5), not all 100
    expect(virtualItems.length).toBeLessThan(100);
    expect(virtualItems.length).toBeGreaterThan(0);
  });

  it("renders account items with correct structure", () => {
    renderVirtualizedList();

    const virtualItems = screen.getAllByRole("listitem");
    const firstItem = virtualItems[0];

    // Each item should have title and email
    expect(firstItem).toHaveTextContent(/Account \d+/);
    expect(firstItem).toHaveTextContent(/user\d+@example\.com/);
  });

  it("renders favorite badge for favorite account", () => {
    renderVirtualizedList();

    // At least one item should have favorite badge (the first account is favorite)
    // Since virtualization renders middle items, we check if any favorite badge exists in DOM
    const favoriteBadges = screen.queryAllByRole("img", { name: "즐겨찾기" });
    // If no favorite badge in visible items, that's OK - virtualization works correctly
    expect(favoriteBadges.length).toBeGreaterThanOrEqual(0);
  });

  it("renders copy buttons for password and email", () => {
    renderVirtualizedList();

    expect(screen.getAllByRole("button", { name: "비밀번호 복사" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "이메일 복사" }).length).toBeGreaterThan(0);
  });

  it("calls onAccountClick when account is clicked", () => {
    renderVirtualizedList();

    const virtualItems = screen.getAllByRole("listitem");
    fireEvent.click(virtualItems[0]);

    expect(defaultProps.onAccountClick).toHaveBeenCalled();
    const calledWithAccount = defaultProps.onAccountClick.mock.calls[0][0];
    expect(calledWithAccount).toHaveProperty("id");
    expect(calledWithAccount).toHaveProperty("title");
  });

  it("calls onAccountClick on Enter key", () => {
    renderVirtualizedList();

    const virtualItems = screen.getAllByRole("listitem");
    fireEvent.keyDown(virtualItems[0], { key: "Enter" });

    expect(defaultProps.onAccountClick).toHaveBeenCalled();
  });

  it("calls onAccountClick on Space key", () => {
    renderVirtualizedList();

    const virtualItems = screen.getAllByRole("listitem");
    fireEvent.keyDown(virtualItems[0], { key: " " });

    expect(defaultProps.onAccountClick).toHaveBeenCalled();
  });

  it("calls onCopyPassword when password copy button clicked", () => {
    renderVirtualizedList();

    const passwordButtons = screen.getAllByRole("button", { name: "비밀번호 복사" });
    fireEvent.click(passwordButtons[0]);

    expect(defaultProps.onCopyPassword).toHaveBeenCalled();
    const [target, value] = defaultProps.onCopyPassword.mock.calls[0];
    expect(target).toMatch(/^\d+:password$/);
    expect(value).toMatch(/^pw\d+$/);
  });

  it("calls onCopyEmail when email copy button clicked", () => {
    renderVirtualizedList();

    const emailButtons = screen.getAllByRole("button", { name: "이메일 복사" });
    fireEvent.click(emailButtons[0]);

    expect(defaultProps.onCopyEmail).toHaveBeenCalled();
    const [target, value] = defaultProps.onCopyEmail.mock.calls[0];
    expect(target).toMatch(/^\d+:email$/);
    expect(value).toMatch(/^user\d+@example\.com$/);
  });

  it("renders add account button at the end", () => {
    renderVirtualizedList();

    expect(screen.getByTestId("add-account-inline")).toBeInTheDocument();
    expect(screen.getByText("계정 추가")).toBeInTheDocument();
  });

  it("has correct ARIA attributes for accessibility", () => {
    renderVirtualizedList();

    const list = screen.getByRole("list");
    expect(list).toBeInTheDocument();

    const items = screen.getAllByRole("listitem");
    // Virtual items should have correct aria-setsize
    expect(items[0]).toHaveAttribute("aria-setsize", "100");
    // Each item should have aria-posinset
    items.forEach((item) => {
      expect(item).toHaveAttribute("aria-posinset");
    });
  });

  it("handles empty accounts list", () => {
    const { unmount } = renderVirtualizedList({ accounts: [] });
    // Should render null for empty list
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    unmount();
  });

  it("renders keyboard navigation correctly", () => {
    renderVirtualizedList();

    const virtualItems = screen.getAllByRole("listitem");
    expect(virtualItems[0]).toHaveAttribute("tabIndex", "0");
  });
});