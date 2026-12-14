import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";

const saveStoresToFile = vi.fn();
vi.mock("@/persistence/vaultPersistence", () => ({
  saveStoresToFile: () => saveStoresToFile(),
}));

import { SaveFailureBanner, LOST_ON_LOCK_MESSAGE } from "./SaveFailureBanner";

const renderBanner = () =>
  render(
    <MemoryRouter>
      <SaveFailureBanner />
    </MemoryRouter>,
  );

describe("SaveFailureBanner", () => {
  beforeEach(() => {
    saveStoresToFile.mockReset();
    useUnsavedChangesStore.getState().reset();
    useSessionStore.setState({ initialized: true, salt: null, cryptoKey: null });
  });

  it("저장 실패가 없으면 아무것도 보이지 않는다", () => {
    renderBanner();
    expect(screen.queryByTestId("save-failure-banner")).not.toBeInTheDocument();
  });

  it("자동백업 설정과 관계없이 사유와 '다시 저장'을 보이고, 다시 저장에 성공하면 사라진다", async () => {
    useUnsavedChangesStore.getState().markSaveFailed("저장 공간이 부족합니다.");
    saveStoresToFile.mockImplementation(async () => {
      useUnsavedChangesStore.getState().markSaved();
    });
    renderBanner();

    expect(screen.getByRole("alert")).toHaveTextContent("저장 공간이 부족합니다.");
    await userEvent.setup().click(screen.getByRole("button", { name: "다시 저장" }));

    expect(saveStoresToFile).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("save-failure-banner")).not.toBeInTheDocument();
  });

  it("닫아도 다시 실패하면 다시 나타난다", async () => {
    useUnsavedChangesStore.getState().markSaveFailed("저장 공간이 부족합니다.");
    renderBanner();

    await userEvent.setup().click(screen.getByRole("button", { name: "저장 실패 배너 닫기" }));
    expect(screen.queryByTestId("save-failure-banner")).not.toBeInTheDocument();

    act(() => useUnsavedChangesStore.getState().markSaveFailed("저장 공간이 부족합니다."));
    expect(screen.getByTestId("save-failure-banner")).toBeInTheDocument();
  });

  it("잠긴 동안에는 보이지 않는다", () => {
    useUnsavedChangesStore.getState().markSaveFailed("x");
    useSessionStore.setState({ salt: new Uint8Array([1]), cryptoKey: null });
    renderBanner();
    expect(screen.queryByTestId("save-failure-banner")).not.toBeInTheDocument();
  });

  it("자동 잠금 때 변경을 버렸으면 잠금 해제 후 한 번 알리고, 확인하면 지운다", async () => {
    useUnsavedChangesStore.getState().markLostOnLock();
    renderBanner();

    expect(screen.getByRole("status")).toHaveTextContent(LOST_ON_LOCK_MESSAGE);
    await userEvent.setup().click(screen.getByRole("button", { name: "확인" }));

    expect(useUnsavedChangesStore.getState().lostOnLock).toBe(false);
    expect(screen.queryByTestId("save-lost-notice")).not.toBeInTheDocument();
  });
});
