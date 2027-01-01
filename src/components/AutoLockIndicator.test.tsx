import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";
import { AutoLockIndicator } from "./AutoLockIndicator";
const renderAt = (path: string, remainingSeconds = 65) =>
  render(<MemoryRouter initialEntries={[path]}><AutoLockIndicator remainingSeconds={remainingSeconds} /></MemoryRouter>);
describe("AutoLockIndicator", () => {
  beforeEach(() => useSessionStore.setState({ activeFileName: "vault.json", initialized: true, cryptoKey: null, salt: null, lockReason: null }));
  it("파일명과 확장자 및 mm:ss 타이머를 하단에 표시", () => {
    renderAt("/accounts");
    expect(screen.getByTestId("active-vault-name")).toHaveTextContent("vault.json");
    expect(screen.getByRole("timer")).toHaveTextContent("자동잠금: 01:05");
    expect(screen.getByTestId("vault-status-strip")).toHaveClass("bottom-0");
  });
  it("하단 탭이 없는 편집 화면에서도 같은 하단 위치", () => {
    renderAt("/accounts/1/edit");
    expect(screen.getByTestId("vault-status-strip")).toHaveClass("bottom-0");
  });
  it("자동 잠금이 꺼지면 파일명은 남고 타이머는 숨김", () => {
    renderAt("/accounts", 0);
    expect(screen.getByTestId("active-vault-name")).toBeVisible();
    expect(screen.queryByRole("timer")).toBeNull();
  });
  it("잠긴 경로에서는 파일명이나 시간이 노출되지 않음", () => {
    renderAt("/auth");
    expect(screen.queryByTestId("vault-status-strip")).toBeNull();
  });
  it("잠금/초기화 전 상태인 계정 경로에서 노출되지 않음", () => {
    useSessionStore.setState({ initialized: false });
    renderAt("/accounts");
    expect(screen.queryByTestId("vault-status-strip")).toBeNull();
  });
  it("암호화된 볼트 키가 없으면 initialized 잔여 상태에서도 숨김", () => {
    useSessionStore.setState({ salt: new Uint8Array([1]), cryptoKey: null });
    renderAt("/accounts");
    expect(screen.queryByTestId("vault-status-strip")).toBeNull();
  });
});
