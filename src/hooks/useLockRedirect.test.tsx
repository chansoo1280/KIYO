import { describe, it, expect, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LockRedirectHandler } from "@/hooks/useLockRedirect";
import { useSessionStore } from "@/store/sessionStore";

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <LockRedirectHandler />
      <Routes>
        <Route path="/auth" element={<div>AUTH</div>} />
        <Route path="/home" element={<div>HOME</div>} />
        <Route path="/error-log" element={<div>ERRORLOG</div>} />
        <Route path="/accounts" element={<div>ACCOUNTS</div>} />
        <Route path="/accounts/:id" element={<div>DETAIL</div>} />
      </Routes>
    </MemoryRouter>,
  );

const fakeKey = {} as CryptoKey;

describe("LockRedirectHandler", () => {
  beforeEach(() => {
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: fakeKey });
  });

  it("열린 볼트가 잠기면(cryptoKey만 지워지면) /auth로 보낸다", async () => {
    renderAt("/accounts/1");
    expect(screen.getByText("DETAIL")).toBeInTheDocument();

    await act(async () => {
      await useSessionStore.getState().clearCryptoKey();
    });

    expect(screen.getByText("AUTH")).toBeInTheDocument();
  });

  it("파일을 닫을 때(activeFileName도 지워짐)는 이동하지 않는다", async () => {
    renderAt("/accounts");

    await act(async () => {
      await useSessionStore.getState().clearSession();
    });

    expect(screen.getByText("ACCOUNTS")).toBeInTheDocument();
  });

  it("이미 /auth 등 잠금 흐름 화면이면 이동하지 않는다", async () => {
    renderAt("/home");

    await act(async () => {
      await useSessionStore.getState().clearCryptoKey();
    });

    expect(screen.getByText("HOME")).toBeInTheDocument();
  });

  it("오류 기록 화면은 잠겨도 그대로 둔다", async () => {
    renderAt("/error-log");

    await act(async () => {
      await useSessionStore.getState().clearCryptoKey();
    });

    expect(screen.getByText("ERRORLOG")).toBeInTheDocument();
  });

  it("키가 원래 없던 상태의 변경에는 반응하지 않는다", async () => {
    useSessionStore.setState({ cryptoKey: null });
    renderAt("/accounts");

    await act(async () => {
      useSessionStore.setState({ lastSyncTime: 1 });
    });

    expect(screen.getByText("ACCOUNTS")).toBeInTheDocument();
  });
});
