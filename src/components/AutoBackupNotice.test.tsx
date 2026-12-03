import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/persistence/autoBackup", () => ({
  verifyAutoBackupFolder: vi.fn(async () => "ok"),
  checkAutoBackupPassword: vi.fn(async () => false),
}));

import { AutoBackupNotice } from "@/components/AutoBackupNotice";
import { useSettingsStore } from "@/store/settingsStore";
import { useAutoBackupStatusStore } from "@/store/autoBackupStatusStore";
import { verifyAutoBackupFolder } from "@/persistence/autoBackup";

const renderNotice = () =>
  render(
    <MemoryRouter>
      <AutoBackupNotice />
    </MemoryRouter>,
  );

describe("AutoBackupNotice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSettingsStore.setState({ autoBackupEnabled: true, autoBackupUri: "content://x", autoBackupNotice: null });
    useAutoBackupStatusStore.setState({ status: "idle", error: null });
  });

  it("문제가 없으면 아무것도 보이지 않고, 열릴 때 폴더를 확인한다", () => {
    const { container } = renderNotice();
    expect(container).toBeEmptyDOMElement();
    expect(verifyAutoBackupFolder).toHaveBeenCalledTimes(1);
  });

  it("권한 철회로 꺼졌으면 한 번 안내하고 확인을 누르면 사라진다", () => {
    useSettingsStore.setState({ autoBackupEnabled: false, autoBackupNotice: "permissionRevoked" });
    renderNotice();
    expect(screen.getByTestId("auto-backup-revoked-notice")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(useSettingsStore.getState().autoBackupNotice).toBeNull();
    expect(screen.queryByTestId("auto-backup-revoked-notice")).not.toBeInTheDocument();
  });

  it("마지막 백업이 실패했으면 저장 상태와 따로 경고한다", () => {
    useAutoBackupStatusStore.setState({ status: "failed", error: "x" });
    renderNotice();
    expect(screen.getByTestId("auto-backup-status-banner")).toHaveTextContent("자동백업 실패");
  });

  it("비밀번호가 사라졌으면 다시 설정하라고 안내한다", () => {
    useAutoBackupStatusStore.setState({ status: "passwordMissing", error: null });
    renderNotice();
    expect(screen.getByTestId("auto-backup-status-banner")).toHaveTextContent("다시 설정");
  });
});
