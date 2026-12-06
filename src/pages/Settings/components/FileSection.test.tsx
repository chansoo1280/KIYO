import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FileSection } from "./FileSection";

vi.mock("@/persistence/vaultPersistence", () => ({
  closeDataFile: vi.fn().mockResolvedValue(undefined),
  renameVault: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/store/sessionStore", () => ({
  useSessionStore: (selector: (state: { activeFileName: string | null }) => unknown) =>
    selector({ activeFileName: "my-vault.json" }),
}));

vi.mock("./VaultRenameDialog", () => ({
  VaultRenameDialog: ({ currentFileName }: { currentFileName: string }) => (
    <div role="dialog" aria-label="파일 이름 변경">
      {currentFileName}
    </div>
  ),
}));

import { closeDataFile } from "@/persistence/vaultPersistence";

const renderSection = () =>
  render(
    <MemoryRouter initialEntries={["/settings/file"]}>
      <Routes>
        <Route path="/settings/file" element={<FileSection />} />
        <Route path="/" element={<p data-testid="home-route">home</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("FileSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("파일 이름 변경은 아이콘 버튼이고 접근성 이름이 '파일 이름 변경'이다", () => {
    renderSection();

    const button = screen.getByRole("button", { name: "파일 이름 변경" });
    expect(button).toHaveTextContent("");
    fireEvent.click(button);
    expect(screen.getByRole("dialog", { name: "파일 이름 변경" })).toHaveTextContent("my-vault.json");
  });

  it("'이동' 클릭 시 대화상자 표시, closeDataFile 미호출", () => {
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "이동" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("다른 파일로 이동")).toBeVisible();
    expect(within(dialog).getByText(/잠기고 닫힙니다/)).toBeVisible();
    expect(within(dialog).getByText(/자동완성/)).toBeVisible();
    expect(within(dialog).getByText(/생체인증/)).toBeVisible();
    expect(closeDataFile).not.toHaveBeenCalled();
  });

  it("'취소' 클릭 시 closeDataFile 미호출, 대화상자 닫힘", () => {
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "이동" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "취소" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(closeDataFile).not.toHaveBeenCalled();
  });

  it("'이동' 확인 시 closeDataFile 호출 후 첫 화면으로 이동", async () => {
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "이동" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "이동" }));

    expect(closeDataFile).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId("home-route")).toBeInTheDocument();
  });

  it("closeDataFile이 실패하면 대화상자에 오류를 보이고 화면에 남는다", async () => {
    vi.mocked(closeDataFile).mockRejectedValueOnce(new Error("boom"));
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "이동" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "이동" }));

    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog-error")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("home-route")).toBeNull();
  });
});
