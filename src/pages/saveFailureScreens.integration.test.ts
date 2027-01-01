import { createElement as h } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, screen, waitFor, cleanup, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Dexie from "dexie";

vi.mock("@/plugins/kiyobackupsecret", () => ({
  KiyoBackupSecret: {
    set: vi.fn().mockResolvedValue(undefined),
    get: vi.fn().mockResolvedValue({ value: null }),
    remove: vi.fn().mockResolvedValue(undefined),
    removeByPrefix: vi.fn().mockResolvedValue(undefined),
  },
}));

import { SaveFailureBanner } from "@/components/SaveFailureBanner";
import AccountDetail from "@/pages/Accounts/AccountDetail";
import AccountEdit from "@/pages/Accounts/AccountEdit";
import TemplateEdit from "@/pages/Templates/TemplateEdit";
import { FileSection } from "@/pages/Settings/components/FileSection";
import { db } from "@/database/db";
import { fileTable } from "@/database/fileTable";
import { createDataFile, lockVault, unlockVault } from "@/persistence/vaultPersistence";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useTemplateStore } from "@/store/templateStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { createTestAccount } from "@/test/fixtures/accountFixtures";

const NO_SPACE = "저장 공간이 부족합니다.";

const failWrites = () =>
  vi.spyOn(db.files, "put").mockRejectedValue(new DOMException("full", "QuotaExceededError"));

const open = (path: string) =>
  act(async () => {
    render(
      h(MemoryRouter, { initialEntries: ["/accounts", path], initialIndex: 1 },
        h(SaveFailureBanner),
        h(Routes, null,
          h(Route, { path: "/accounts/new", element: h(AccountEdit) }),
          h(Route, { path: "/accounts/:id", element: h(AccountDetail) }),
          h(Route, { path: "/accounts", element: h("p", null, "계정 목록 화면") }),
          h(Route, { path: "/templates/new", element: h(TemplateEdit) }),
          h(Route, { path: "/templates/:id", element: h(TemplateEdit) }),
          h(Route, { path: "/templates", element: h("p", null, "템플릿 목록 화면") }),
          h(Route, { path: "/settings", element: h(FileSection) }),
        ),
      ),
    );
  });

const click = (element: HTMLElement) => act(async () => { fireEvent.click(element); });
const clickSave = async () => click(await screen.findByRole("button", { name: "저장" }));
const clickInDialog = (name: string) =>
  click(within(screen.getByRole("dialog")).getByRole("button", { name }));

const readVault = async (fileName = "v.json") => {
  await act(async () => { await lockVault(); });
  let data: Awaited<ReturnType<typeof unlockVault>> = null;
  await act(async () => { data = await unlockVault(fileName, "1111"); });
  return data!;
};

describe("저장이 실패했을 때의 화면 (vault-persistence.md FR-6)", () => {
  beforeEach(async () => {
    await Dexie.delete("kiyo-db");
    await db.open();
    useSessionStore.setState({ activeFileName: null, cryptoKey: null, salt: null, initialized: false });
    useUnsavedChangesStore.getState().reset();
    await createDataFile("v.json", "1111");
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.files.clear();
  });

  it("새 계정 저장이 여러 번 실패한 뒤 고쳐서 다시 저장해도 계정은 하나이고 마지막 값이 남는다", async () => {
    await open("/accounts/new");
    const title = screen.getByLabelText(/^제목/);
    fireEvent.change(title, { target: { value: "처음 제목" } });
    const failuresBefore = useUnsavedChangesStore.getState().failureCount;
    const put = failWrites();
    await clickSave();
    expect(await screen.findByTestId("account-edit-error")).toHaveTextContent(NO_SPACE);
    await clickSave();
    await waitFor(() => expect(useUnsavedChangesStore.getState().failureCount).toBe(failuresBefore + 2));
    await screen.findByRole("button", { name: "저장" });

    put.mockRestore();
    fireEvent.change(title, { target: { value: "고친 제목" } });
    await clickSave();

    expect(await screen.findByRole("heading", { name: "고친 제목" })).toBeInTheDocument();
    expect(screen.queryByTestId("save-failure-banner")).toBeNull();
    const saved = (await readVault()).accounts.map((a) => a.title);
    expect(saved.filter((t) => t === "처음 제목" || t === "고친 제목")).toEqual(["고친 제목"]);
  });

  it("새 템플릿 저장이 실패한 뒤 다시 저장해도 템플릿은 하나다", async () => {
    await open("/templates/new");
    fireEvent.change(screen.getByLabelText(/^템플릿 이름/), { target: { value: "새 양식" } });
    await click(screen.getByRole("button", { name: "필드 추가" }));
    fireEvent.change(screen.getByPlaceholderText("항목 이름"), { target: { value: "메모" } });
    const put = failWrites();
    await clickSave();
    expect(await screen.findByTestId("save-failure-banner")).toBeInTheDocument();
    expect(screen.queryByText("템플릿 목록 화면")).toBeNull();

    put.mockRestore();
    await clickSave();

    expect(await screen.findByText("템플릿 목록 화면")).toBeInTheDocument();
    expect((await readVault()).templates.filter((t) => t.name === "새 양식")).toHaveLength(1);
  });

  it("계정 삭제가 저장되지 않으면 확인 창에 사유를 보이고, 다시 누르면 삭제를 저장한다", async () => {
    const account = await useAccountStore.getState().addAccount(createTestAccount({ title: "지울 계정" }));
    await open(`/accounts/${account.id}`);
    await click(screen.getByRole("button", { name: "삭제" }));
    const put = failWrites();
    await clickInDialog("삭제");

    expect(await screen.findByTestId("confirm-dialog-error")).toHaveTextContent(NO_SPACE);
    expect(screen.queryByText("계정 정보를 찾을 수 없습니다.")).toBeNull();

    put.mockRestore();
    await clickInDialog("삭제");

    expect(await screen.findByText("계정 목록 화면")).toBeInTheDocument();
    expect((await readVault()).accounts.map((a) => a.title)).not.toContain("지울 계정");
  });

  it("계정 삭제가 저장되지 않은 채 창을 닫으면 저장 실패 배너가 있는 목록으로 간다", async () => {
    const account = await useAccountStore.getState().addAccount(createTestAccount({ title: "지울 계정" }));
    await open(`/accounts/${account.id}`);
    await click(screen.getByRole("button", { name: "삭제" }));
    failWrites();
    await clickInDialog("삭제");
    await screen.findByTestId("confirm-dialog-error");
    await clickInDialog("취소");

    expect(await screen.findByText("계정 목록 화면")).toBeInTheDocument();
    expect(screen.getByTestId("save-failure-banner")).toBeInTheDocument();
  });

  it("템플릿 삭제가 저장되지 않은 채 창을 닫으면 저장 실패 배너가 있는 목록으로 간다", async () => {
    const template = await useTemplateStore.getState().addTemplate({
      name: "지울 양식", fields: [], sortOrder: 99,
    } as unknown as Parameters<ReturnType<typeof useTemplateStore.getState>["addTemplate"]>[0]);
    await open(`/templates/${template.id}`);
    await click(screen.getByRole("button", { name: "삭제" }));
    failWrites();
    await clickInDialog("삭제");
    expect(await within(screen.getByRole("dialog")).findByText(NO_SPACE)).toBeInTheDocument();
    await clickInDialog("취소");

    expect(await screen.findByText("템플릿 목록 화면")).toBeInTheDocument();
    expect(screen.getByTestId("save-failure-banner")).toBeInTheDocument();
  });

  it("이름은 바뀌고 뒤이은 저장만 실패하면 이름 변경을 알리고 저장 실패는 배너로 알린다", async () => {
    await open("/settings");
    await click(screen.getByTestId("settings-rename-vault"));
    fireEvent.change(screen.getByTestId("vault-rename-input"), { target: { value: "renamed" } });
    const upsert = vi.spyOn(fileTable, "upsertFileRecord")
      .mockRejectedValue(new DOMException("full", "QuotaExceededError"));
    await clickInDialog("변경");

    expect(await screen.findByText("파일 이름이 변경되었습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    const banner = screen.getByTestId("save-failure-banner");

    upsert.mockRestore();
    await click(within(banner).getByRole("button", { name: "다시 저장" }));
    await waitFor(() => expect(screen.queryByTestId("save-failure-banner")).toBeNull());
    expect((await readVault("renamed.json")).fileName).toBe("renamed.json");
  });

  it("이름 변경 자체가 실패하면 창에 오류를 보이고 완료라고 알리지 않는다", async () => {
    await open("/settings");
    await click(screen.getByTestId("settings-rename-vault"));
    fireEvent.change(screen.getByTestId("vault-rename-input"), { target: { value: "renamed" } });
    vi.spyOn(fileTable, "renameFileRecord")
      .mockRejectedValue(new DOMException("full", "QuotaExceededError"));
    await clickInDialog("변경");

    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("파일 이름이 변경되었습니다.")).toBeNull();
    expect(useSessionStore.getState().activeFileName).toBe("v.json");
  });
});
