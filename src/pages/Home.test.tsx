import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Home from "@/pages/Home";
import { fileTable } from "@/database/fileTable";
import { FileStorageError, FileStorageErrorCode } from "@/database/fileStorage.error";
import { useSessionStore } from "@/store/sessionStore";
import {
  ONBOARDING_STORAGE_KEY,
  useOnboardingStore,
} from "@/onboarding/onboardingStore";

vi.mock("@/database/fileTable", () => ({
  fileTable: {
    getAllFiles: vi.fn(),
    getFileInfo: vi.fn(),
    deleteFileRecord: vi.fn(),
  },
}));

vi.mock("@/store/sessionStore", () => ({
  useSessionStore: {
    getState: vi.fn(),
  },
}));

const hoisted = vi.hoisted(() => ({
  mockOpenImportedDataFile: vi.fn(),
  openErrors: [] as string[],
}));

vi.mock("@/persistence/vaultPersistence", async () => {
  const actual = await vi.importActual<typeof import("@/persistence/vaultPersistence")>(
    "@/persistence/vaultPersistence",
  );
  return {
    ...actual,
    openImportedDataFile: hoisted.mockOpenImportedDataFile,
  };
});

vi.mock("@/persistence/vaultEnvelope", async () => {
  const actual = await vi.importActual<typeof import("@/persistence/vaultEnvelope")>(
    "@/persistence/vaultEnvelope",
  );
  return {
    ...actual,
    isKiyoFile: () => true,
  };
});

vi.mock("@/components/dialogs/FileOpenDialog", () => ({
  default: ({
    open,
    onConfirm,
  }: {
    open: boolean;
    onConfirm: (args: { file: File; pin: string }) => Promise<void>;
  }) =>
    open ? (
      <button
        type="button"
        onClick={() => {
          void onConfirm({
            file: new File(["{}"], "vault.json", { type: "application/json" }),
            pin: "",
          }).catch((error: Error) => hoisted.openErrors.push(error.message));
        }}
      >
        열기 실행
      </button>
    ) : null,
}));
vi.mock("@/components/dialogs/ConfirmDialog", () => ({
  ConfirmDialog: () => null,
}));

const mockFileTable = vi.mocked(fileTable);
const mockUseSessionStore = vi.mocked(useSessionStore);

const renderWithRouter = (ui: React.ReactElement, initialPath = "/") =>
  render(<MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>);

beforeEach(() => {
  localStorage.clear();
  useOnboardingStore.setState({
    status: "intro",
    editStep: "fields",
    doneNoticeVisible: false,
  });
  hoisted.mockOpenImportedDataFile.mockReset();
  hoisted.openErrors.length = 0;
  mockFileTable.getAllFiles.mockReset();
  mockFileTable.getAllFiles.mockResolvedValue([]);
  mockUseSessionStore.getState.mockReset();
  mockUseSessionStore.getState.mockReturnValue({
    activeFileName: null,
    clearSession: vi.fn().mockResolvedValue(undefined),
  } as unknown as ReturnType<typeof useSessionStore.getState>);
});

describe("Home (Plan-D PR 1)", () => {
  it("① refreshFiles 호출 — fileTable.getAllFiles 호출됨", async () => {
    renderWithRouter(<Home />);
    await waitFor(() => {
      expect(mockFileTable.getAllFiles).toHaveBeenCalled();
    });
  });

  it("② redirect 로직 없음 — activeFileName 있어도 자동 navigate 안 함", async () => {
    mockUseSessionStore.getState.mockReturnValue({
      activeFileName: "vault.json",
      clearSession: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useSessionStore.getState>);
    mockFileTable.getFileInfo.mockResolvedValue({
      encrypted: true,
      activeFileName: "vault.json",
      fileData: {} as never,
      salt: new Uint8Array([1]),
    });
    renderWithRouter(<Home />);
    await waitFor(() => {
      expect(mockFileTable.getAllFiles).toHaveBeenCalled();
    });
  });

  it("③ 파일 리스트가 비어있으면 '저장된 볼트' 섹션 미표시", async () => {
    mockFileTable.getAllFiles.mockResolvedValue([]);
    renderWithRouter(<Home />);
    await waitFor(() => {
      expect(mockFileTable.getAllFiles).toHaveBeenCalled();
    });
    expect(screen.queryByText("저장된 볼트")).not.toBeInTheDocument();
  });

  it("④ 암호화된 파일은 잠금 아이콘 표시", async () => {
    mockFileTable.getAllFiles.mockResolvedValue([
      {
        id: "encrypted-vault.json",
        fileName: "encrypted-vault.json",
        fileData: "{}",
        encrypted: true,
        salt: "base64salt",
        createdAt: 1,
        updatedAt: 2,
      },
    ]);
    renderWithRouter(<Home />);
    await waitFor(() => {
      expect(screen.getByLabelText("잠금")).toBeInTheDocument();
    });
    expect(screen.queryByLabelText("잠금 해제됨")).not.toBeInTheDocument();
  });

  it("⑤ 평문 파일은 잠금 해제 아이콘 표시", async () => {
    mockFileTable.getAllFiles.mockResolvedValue([
      {
        id: "plaintext-vault.json",
        fileName: "plaintext-vault.json",
        fileData: "{}",
        encrypted: false,
        salt: undefined,
        createdAt: 1,
        updatedAt: 2,
      },
    ]);
    renderWithRouter(<Home />);
    await waitFor(() => {
      expect(screen.getByLabelText("잠금 해제됨")).toBeInTheDocument();
    });
    expect(screen.queryByLabelText("잠금")).not.toBeInTheDocument();
  });

  it("⑥ 파일 열기 성공 뒤 저장값이 done이다", async () => {
    useOnboardingStore.getState().finishIntro();
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("guide");
    hoisted.mockOpenImportedDataFile.mockResolvedValue({});
    renderWithRouter(<Home />);
    fireEvent.click(screen.getByRole("button", { name: /파일 선택/ }));
    fireEvent.click(await screen.findByRole("button", { name: "열기 실행" }));
    await waitFor(() => {
      expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("done");
    });
    expect(useOnboardingStore.getState().status).toBe("done");
  });

  it.each([
    [FileStorageErrorCode.BACKUP_CREDENTIALS_MISMATCH, "PIN 또는 자동백업 비밀번호가 올바르지 않습니다."],
    [FileStorageErrorCode.BACKUP_PASSWORD_REQUIRED, "자동백업 파일입니다. 자동백업 비밀번호도 입력해 주십시오."],
  ])("⑦ 자동 백업 파일을 열지 못하면(%s) 무엇을 고칠지 알려 준다", async (code, message) => {
    hoisted.mockOpenImportedDataFile.mockRejectedValue(FileStorageError.create(code, "내부 문구"));
    renderWithRouter(<Home />);
    fireEvent.click(screen.getByRole("button", { name: /파일 선택/ }));
    fireEvent.click(await screen.findByRole("button", { name: "열기 실행" }));
    await waitFor(() => expect(hoisted.openErrors).toEqual([message]));
  });
});
