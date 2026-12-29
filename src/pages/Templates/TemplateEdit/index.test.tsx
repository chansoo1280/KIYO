import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";
import { FileStorageError, FileStorageErrorCode } from "@/database/fileStorage.error";
import TemplateEdit from "./index";

const mockCreateTemplate = vi.fn();
const mockUpdateTemplate = vi.fn();
const mockDeleteTemplate = vi.fn();
const mockLoadTemplates = vi.fn();

vi.mock("@/store/templateStore", () => ({
  useTemplateStore: (selector?: (state: unknown) => unknown) => {
    const state = {
      templates: [
        {
          id: "tmpl-1",
          name: "로그인",
          description: "기본 로그인",
          icon: "📋",
          sortOrder: 0,
          fields: [
            { label: "아이디", type: "text" },
            { label: "비밀번호", type: "password" },
          ],
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      isLoading: false,
      initialized: true,
      loadTemplates: mockLoadTemplates,
      createTemplate: mockCreateTemplate,
      updateTemplate: mockUpdateTemplate,
      deleteTemplate: mockDeleteTemplate,
      getTemplate: () => ({
        id: "tmpl-1",
        name: "로그인",
        description: "기본 로그인",
        icon: "📋",
        sortOrder: 0,
        fields: [
          { label: "아이디", type: "text" as const, defaultValue: "", options: [] },
          { label: "비밀번호", type: "password" as const, defaultValue: "", options: [] },
        ],
        createdAt: 1000,
        updatedAt: 1000,
      }),
    };
    if (typeof selector === "function") {
      return selector(state);
    }
    return state;
  },
}));

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const renderEdit = (path = "/templates/tmpl-1/edit") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/templates/:id/edit" element={<TemplateEdit />} />
        <Route path="/templates/new" element={<TemplateEdit />} />
        <Route path="/templates" element={<div>templates-list</div>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  useSessionStore.setState({ initialized: true });
});

describe("TemplateEdit (Plan-B-3 + Plan-A1 catch 회귀)", () => {
  beforeEach(() => {
    mockCreateTemplate.mockReset();
    mockUpdateTemplate.mockReset();
    mockDeleteTemplate.mockReset();
    mockLoadTemplates.mockReset();
  });

  it("① Button 렌더: 4개 인라인 버튼이 <Button> 컴포넌트로 마이그레이션됨 (data-testid='button')", () => {
    renderEdit();

    const buttons = screen.getAllByTestId("button");
    expect(buttons.length).toBeGreaterThanOrEqual(4);

    expect(screen.getByRole("button", { name: "삭제" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "뒤로 가기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "저장" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "필드 추가" })).toBeInTheDocument();
  });

  it("② 저장 catch — Plan-A1 mapError 경로: updateTemplate reject 시 setErrors([mapError(err)])로 가시화", async () => {
    const fileStorageError = FileStorageError.create(
      FileStorageErrorCode.PIN_MISMATCH,
      "PIN mismatch",
    );
    mockUpdateTemplate.mockRejectedValueOnce(fileStorageError);

    renderEdit();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(screen.getByText(/PIN/)).toBeInTheDocument();
    });

    expect(mockUpdateTemplate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("templates-list")).not.toBeInTheDocument();
  });

  it("③ 삭제 catch — Plan-A1 mapError + setShowDeleteConfirm(false) 호출 안 함: 모달 유지 + 에러 가시화", async () => {
    const fileStorageError = FileStorageError.create(
      FileStorageErrorCode.FILE_DELETE_ERROR,
      "Delete failed",
    );
    mockDeleteTemplate.mockRejectedValueOnce(fileStorageError);

    renderEdit();

    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "삭제" }));
    await waitFor(() => {
      expect(screen.getByText("템플릿 삭제")).toBeInTheDocument();
    });

    const confirmButton = screen.getAllByRole("button", { name: "삭제" })[1];
    await user.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText("템플릿 삭제")).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText(/파일을 삭제할 수 없습니다/)).toBeInTheDocument();
    });

    expect(mockDeleteTemplate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("templates-list")).not.toBeInTheDocument();
  });

  describe("TemplateEdit - 자동완성 사용 기본값 스위치 (FR-12 US3)", () => {
    beforeEach(() => {
      mockCreateTemplate.mockReset();
      mockUpdateTemplate.mockReset();
      mockDeleteTemplate.mockReset();
      mockLoadTemplates.mockReset();
    });

    it("기존 템플릿: 스위치 켜짐", () => {
      renderEdit();
      const switchEl = screen.getByRole("switch", {
        name: /^자동완성 사용 기본값 (켜짐|꺼짐)$/,
      });
      expect(switchEl).toHaveAttribute("aria-checked", "true");
    });

    it("끄고 저장하면 updateTemplate에 autofillEnabled: false", async () => {
      const user = userEvent.setup();
      renderEdit();
      const switchEl = screen.getByRole("switch", {
        name: /^자동완성 사용 기본값 (켜짐|꺼짐)$/,
      });
      await user.click(switchEl);
      await user.click(screen.getByRole("button", { name: "저장" }));
      await waitFor(() => {
        expect(mockUpdateTemplate).toHaveBeenCalledTimes(1);
      });
      const saved = mockUpdateTemplate.mock.calls[0][1];
      expect(saved.autofillEnabled).toBe(false);
    });

    it("다시 켜고 저장하면 autofillEnabled가 undefined", async () => {
      const user = userEvent.setup();
      renderEdit();
      const switchEl = screen.getByRole("switch", {
        name: /^자동완성 사용 기본값 (켜짐|꺼짐)$/,
      });
      await user.click(switchEl); // 켜짐 → 꺼짐
      await user.click(switchEl); // 꺼짐 → 켜짐
      await user.click(screen.getByRole("button", { name: "저장" }));
      await waitFor(() => {
        expect(mockUpdateTemplate).toHaveBeenCalledTimes(1);
      });
      const saved = mockUpdateTemplate.mock.calls[0][1];
      expect(saved.autofillEnabled).toBeUndefined();
    });
  });
});

describe("TemplateEdit - 항목 편집 유지", () => {
  beforeEach(() => mockUpdateTemplate.mockReset());

  it("항목 이름을 이어서 입력해도 포커스와 값이 유지된다", async () => {
    const user = userEvent.setup();
    renderEdit();
    const name = screen.getAllByPlaceholderText("항목 이름")[0];
    await user.clear(name);
    await user.type(name, "ABCDE");
    expect(name).toHaveFocus();
    expect(name).toHaveValue("ABCDE");
  });

  it("선택 옵션을 적은 항목을 옮겨도 옵션이 따라가고, 저장 값에 화면용 키가 없다", async () => {
    mockUpdateTemplate.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderEdit();
    const editors = () => screen.getAllByTestId("template-field-editor");
    await user.selectOptions(within(editors()[0]).getAllByRole("combobox")[0], "select");
    await user.type(within(editors()[0]).getByPlaceholderText(/옵션1/), "가{enter}나");
    await user.click(within(editors()[0]).getByRole("button", { name: "아이디 아래로 이동" }));
    expect(within(editors()[1]).getByPlaceholderText(/옵션1/)).toHaveValue("가\n나");
    expect(within(editors()[0]).queryByPlaceholderText(/옵션1/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(mockUpdateTemplate).toHaveBeenCalledTimes(1));
    expect(mockUpdateTemplate.mock.calls[0][1].fields).toEqual([
      { label: "비밀번호", type: "password", defaultValue: "", options: [] },
      { label: "아이디", type: "select", defaultValue: "", options: ["가", "나"] },
    ]);
  });

  it("드래그 핸들에서 방향키로 한 칸씩 옮기고 위치를 알리며, 처음과 끝에서는 옮기지 않는다", async () => {
    mockUpdateTemplate.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderEdit();
    const names = () => screen.getAllByPlaceholderText("항목 이름").map((input) => (input as HTMLInputElement).value);
    expect(screen.getByRole("button", { name: "아이디 위로 이동" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "비밀번호 아래로 이동" })).toBeDisabled();

    screen.getByRole("button", { name: "아이디 순서 드래그" }).focus();
    await user.keyboard("{ArrowUp}");
    expect(names()).toEqual(["아이디", "비밀번호"]);
    await user.keyboard("{ArrowDown}");
    expect(names()).toEqual(["비밀번호", "아이디"]);
    expect(screen.getByText("아이디: 2번째 항목으로 이동했습니다.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(mockUpdateTemplate).toHaveBeenCalledTimes(1));
    expect(mockUpdateTemplate.mock.calls[0][1].fields.map((field: { label: string }) => field.label)).toEqual(["비밀번호", "아이디"]);
  });
});
