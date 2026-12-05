import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";

vi.mock("@/database/fileTable", () => ({
  fileTable: { getFileInfo: vi.fn().mockResolvedValue({ encrypted: true }) },
}));

vi.mock("@/plugins/kiyosecurekey", () => ({
  KiyoSecureKey: { hasKey: vi.fn().mockResolvedValue({ exists: false }) },
}));

import Auth from "./Auth";

const renderAuth = () =>
  render(
    <MemoryRouter initialEntries={["/auth"]}>
      <Auth />
    </MemoryRouter>,
  );

describe("Auth 자동 잠금 안내", () => {
  beforeEach(() => {
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: null, lockReason: null });
  });

  it("자동 잠금으로 들어오면 안내 문구를 보여 준다", async () => {
    useSessionStore.setState({ lockReason: "auto" });
    renderAuth();
    expect(await screen.findByTestId("auto-lock-notice")).toHaveTextContent("자동으로 잠겼습니다");
  });

  it("그 외에는 안내 문구를 보여 주지 않는다", () => {
    renderAuth();
    expect(screen.queryByTestId("auto-lock-notice")).not.toBeInTheDocument();
  });
});
