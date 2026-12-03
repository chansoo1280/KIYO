import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/database/fileTable", () => ({
  fileTable: {
    getAllFileNames: vi.fn(async () => ["mine.json", "taken.json"]),
  },
}));

import { VaultRenameDialog, DUPLICATE_NAME_MESSAGE } from "./VaultRenameDialog";

const renderDialog = (onConfirm = vi.fn(async () => {})) => {
  render(
    <VaultRenameDialog
      open
      currentFileName="mine.json"
      onClose={vi.fn()}
      onConfirm={onConfirm}
    />,
  );
  return { onConfirm, input: screen.getByTestId("vault-rename-input") as HTMLInputElement };
};

describe("VaultRenameDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("제목은 '파일 이름 변경'이고 현재 이름(확장자 제외)이 채워져 있다", () => {
    const { input } = renderDialog();
    expect(screen.getByText("파일 이름 변경")).toBeInTheDocument();
    expect(input.value).toBe("mine");
  });

  it("이름이 그대로면 변경 버튼이 비활성화된다", () => {
    renderDialog();
    expect(screen.getByRole("button", { name: "변경" })).toBeDisabled();
  });

  it("같은 이름의 파일이 있으면 안내하고 막는다", async () => {
    const { input } = renderDialog();
    fireEvent.change(input, { target: { value: "taken" } });
    expect(await screen.findByText(DUPLICATE_NAME_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "변경" })).toBeDisabled();
  });

  it("사용할 수 없는 문자가 있으면 막는다", () => {
    const { input } = renderDialog();
    fireEvent.change(input, { target: { value: "a/b" } });
    expect(screen.getByTestId("vault-rename-error")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "변경" })).toBeDisabled();
  });

  it("올바른 새 이름이면 앞뒤 공백을 지우고 onConfirm에 넘긴다", async () => {
    const { input, onConfirm } = renderDialog();
    await waitFor(() => expect(input.value).toBe("mine"));
    fireEvent.change(input, { target: { value: "  fresh  " } });
    fireEvent.click(screen.getByRole("button", { name: "변경" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("fresh"));
  });
});
