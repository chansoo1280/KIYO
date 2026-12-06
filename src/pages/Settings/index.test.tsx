import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Settings from "@/pages/Settings";

vi.mock("@/persistence/vaultPersistence", () => ({
  closeDataFile: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

import { closeDataFile } from "@/persistence/vaultPersistence";

const renderSettings = () =>
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <Settings />
    </MemoryRouter>,
  );

describe("Settings - 파일변경 이동 확인", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("(a) '이동' 클릭 시 대화상자 표시, closeDataFile 미호출", () => {
    renderSettings();

    fireEvent.click(screen.getByRole("button", { name: /이동/ }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeVisible();
    expect(within(dialog).getByText(/다른 파일로 이동/)).toBeVisible();
    expect(within(dialog).getByText(/현재 파일이 잠기고 닫힙니다/)).toBeVisible();
    expect(within(dialog).getByText(/자동완성/)).toBeVisible();
    expect(within(dialog).getByText(/생체인증/)).toBeVisible();
    expect(closeDataFile).not.toHaveBeenCalled();
  });

  it("(b) '취소' 클릭 시 closeDataFile 미호출, 대화상자 닫힘", () => {
    renderSettings();

    fireEvent.click(screen.getByRole("button", { name: /이동/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /취소/ }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(closeDataFile).not.toHaveBeenCalled();
  });

  it("(c) '이동' 확인 클릭 시 closeDataFile 호출", () => {
    renderSettings();

    fireEvent.click(screen.getByRole("button", { name: /이동/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /이동/ }));

    expect(closeDataFile).toHaveBeenCalledTimes(1);
  });
});
