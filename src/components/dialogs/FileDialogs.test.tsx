import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import FileOpenDialog from "@/components/dialogs/FileOpenDialog";
import FileCreateDialog from "@/components/dialogs/FileCreateDialog";
import ExportFileDialog from "@/components/dialogs/ExportFileDialog";

describe("FileOpenDialog - Component Tests", () => {
  it("open=false일 때 아무것도 렌더링하지 않음", () => {
    render(<FileOpenDialog open={false} onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("open=true일 때 다이얼로그 렌더링", () => {
    render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("파일 열기")).toBeInTheDocument();
  });

  it("파일 선택 버튼이 표시됨", () => {
    render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("파일 선택")).toBeInTheDocument();
  });

  it("확인 버튼 비활성화: 파일 선택 안 함", () => {
    render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "열기" })).toBeDisabled();
  });

  it("취소 버튼이 있음", () => {
    render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "취소" })).toBeInTheDocument();
  });

  it("닫기 버튼 클릭 시 onClose 호출", () => {
    const onClose = vi.fn();
    render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText("닫기"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("FileOpenDialog - 파일 형식 판정 (docs/specs/auto-backup.md 미결 이슈 6, 10)", () => {
  const pick = (container: HTMLElement, name: string, json: unknown) => {
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([typeof json === "string" ? json : JSON.stringify(json)], name, {
      type: "application/json",
    });
    fireEvent.change(input, { target: { files: [file] } });
  };

  const autoBackupFile = {
    version: 2,
    encrypted: true,
    protection: "pin+backup-password",
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600000 },
    salt: "c2FsdA==",
    iv: "aXY=",
    ciphertext: "Y3Q=",
    passwordSetAt: new Date(2026, 11, 1, 12).getTime(),
  };

  it("자동백업 파일(protection)이면 비밀번호 입력란과 비밀번호를 정한 날짜를 보여 준다", async () => {
    const { container } = render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    pick(container, "v.json", autoBackupFile);
    expect(await screen.findByTestId("restore-backup-password")).toBeInTheDocument();
    expect(screen.getByTestId("restore-backup-password-hint")).toHaveTextContent("2026-12-01");
  });

  it("version 2라도 자동백업 형식이 아니면 지원하지 않는 형식으로 막는다", async () => {
    const { container } = render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    pick(container, "v.json", { version: 2, encrypted: true, salt: "a", iv: "b", ciphertext: "c" });
    expect(await screen.findByTestId("restore-file-error")).toBeInTheDocument();
    expect(screen.queryByTestId("restore-backup-password")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "열기" })).toBeDisabled();
  });

  it("JSON이 아니면 지원하지 않는 형식으로 막는다", async () => {
    const { container } = render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    pick(container, "v.json", "not json");
    expect(await screen.findByTestId("restore-file-error")).toBeInTheDocument();
  });

  it("일반 암호화 볼트는 PIN만 받는다", async () => {
    const { container } = render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    pick(container, "v.json", { version: 1, encrypted: true, salt: "a", iv: "b", ciphertext: "c" });
    await waitFor(() => expect(screen.getByText("PIN 번호")).toBeInTheDocument());
    expect(screen.queryByTestId("restore-backup-password")).not.toBeInTheDocument();
    expect(screen.queryByTestId("restore-file-error")).not.toBeInTheDocument();
  });

  it("내보내기 파일(v3)은 PIN 대신 내보내기 비밀번호 하나와 PIN 변경 안내를 보여 준다", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const { container } = render(<FileOpenDialog open={true} onConfirm={onConfirm} onClose={vi.fn()} />);
    pick(container, "v.json", {
      version: 3,
      encrypted: true,
      protection: "export-password",
      kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600000 },
      salt: "c2FsdA==",
      iv: "aXY=",
      ciphertext: "Y3Q=",
    });
    const input = await screen.findByTestId("restore-export-password");
    expect(screen.getByTestId("restore-export-pin-hint")).toHaveTextContent("PIN 변경");
    expect(screen.queryByText("PIN 번호")).not.toBeInTheDocument();
    expect(screen.queryByTestId("restore-backup-password")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "a".repeat(11) } });
    expect(screen.getByRole("button", { name: "열기" })).toBeDisabled();
    fireEvent.change(input, { target: { value: "a".repeat(12) } });
    expect(screen.getByRole("button", { name: "열기" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "열기" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0]).toMatchObject({ pin: "a".repeat(12), backupPassword: undefined });
  });

  it("평문 볼트는 아무것도 묻지 않고 바로 열 수 있다", async () => {
    const { container } = render(<FileOpenDialog open={true} onConfirm={vi.fn()} onClose={vi.fn()} />);
    pick(container, "v.json", {
      version: 1,
      fileName: "v.json",
      updatedAt: 1,
      accounts: [],
      templates: [],
      metadata: [],
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "열기" })).toBeEnabled());
    expect(screen.queryByText("PIN 번호")).not.toBeInTheDocument();
  });
});

describe("FileCreateDialog - Component Tests", () => {
  it("open=false일 때 아무것도 렌더링하지 않음", () => {
    render(
      <FileCreateDialog
        open={false}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("open=true일 때 다이얼로그 렌더링", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="파일 생성 설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("파일 생성")).toBeInTheDocument();
    expect(screen.getByText("파일 생성 설명")).toBeInTheDocument();
  });

  it("기본 파일명 표시 (확장자 제외)", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="myvault.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByDisplayValue("myvault")).toBeInTheDocument();
  });

  it("파일명 입력 시 상태 업데이트", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    const input = screen.getByDisplayValue("new");
    fireEvent.change(input, { target: { value: "custom" } });
    expect(screen.getByDisplayValue("custom")).toBeInTheDocument();
  });

  it("암호화 체크박스 기본 체크됨", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole("checkbox", { name: "파일 암호화 사용" })).toBeChecked();
  });

  it("암호화 체크 해제/체크 토글 동작", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    
    const checkbox = screen.getByRole("checkbox", { name: "파일 암호화 사용" });
    expect(checkbox).toBeChecked();
    
    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
    
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  it("체크박스 토글 시 파일명 값이 유지되어야 함", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    
    const fileNameInput = screen.getByDisplayValue("new");
    fireEvent.change(fileNameInput, { target: { value: "my-custom-vault" } });
    expect(screen.getByDisplayValue("my-custom-vault")).toBeInTheDocument();
    
    const checkbox = screen.getByRole("checkbox", { name: "파일 암호화 사용" });
    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
    
    expect(screen.getByDisplayValue("my-custom-vault")).toBeInTheDocument();
    
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    
    expect(screen.getByDisplayValue("my-custom-vault")).toBeInTheDocument();
  });

  it("취소/닫기 버튼이 있음", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "취소" })).toBeInTheDocument();
    expect(screen.getByLabelText("닫기")).toBeInTheDocument();
  });

  it("닫기 버튼 클릭 시 onClose 호출", () => {
    const onClose = vi.fn();
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByLabelText("닫기"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("PIN 3자리 입력 시 '생성' 버튼 disabled", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const createBtn = screen.getByRole("button", { name: "생성" });
    expect(createBtn).toBeDisabled();

    const pwdInputs = document.querySelectorAll('input[type="password"]');
    expect(pwdInputs.length).toBeGreaterThanOrEqual(1);
    const pin = pwdInputs[0] as HTMLInputElement;

    fireEvent.change(pin, { target: { value: "123" } });
    expect(createBtn).toBeDisabled();

    fireEvent.change(pin, { target: { value: "1234" } });
    expect(createBtn).not.toBeDisabled();
  });

  it("암호화 비활성화 시 PIN 길이와 무관하게 '생성' 버튼 enabled", () => {
    render(
      <FileCreateDialog
        open={true}
        title="파일 생성"
        description="설명"
        defaultValue="new.json"
        confirmLabel="생성"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const checkbox = screen.getByRole("checkbox", { name: "파일 암호화 사용" });
    fireEvent.click(checkbox);

    const createBtn = screen.getByRole("button", { name: "생성" });
    expect(createBtn).not.toBeDisabled();
  });
});
describe("ExportFileDialog", () => {
  const renderDialog = (onConfirm = vi.fn().mockResolvedValue(undefined)) => {
    render(<ExportFileDialog open={true} defaultValue="v-backup.json" onConfirm={onConfirm} onClose={vi.fn()} />);
    return onConfirm;
  };
  const save = () => screen.getByRole("button", { name: "저장" });

  it("암호화가 기본으로 켜져 있고 비밀번호가 없으면 저장할 수 없다", () => {
    renderDialog();
    expect(screen.getByLabelText("파일 암호화 사용")).toBeChecked();
    expect(save()).toBeDisabled();
  });

  it("11자면 길이 안내와 함께 막고, 12자 + 같은 확인 값이면 저장한다", async () => {
    const onConfirm = renderDialog();
    fireEvent.change(screen.getByTestId("export-password"), { target: { value: "a".repeat(11) } });
    fireEvent.change(screen.getByTestId("export-password-confirm"), { target: { value: "a".repeat(11) } });
    expect(screen.getByTestId("export-password-length")).toBeInTheDocument();
    expect(save()).toBeDisabled();

    fireEvent.change(screen.getByTestId("export-password"), { target: { value: "a".repeat(12) } });
    fireEvent.change(screen.getByTestId("export-password-confirm"), { target: { value: "a".repeat(12) } });
    expect(screen.queryByTestId("export-password-length")).not.toBeInTheDocument();
    expect(save()).toBeEnabled();

    fireEvent.click(save());
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0]).toEqual({
      fileName: "v-backup.json",
      encrypted: true,
      password: "a".repeat(12),
    });
  });

  it("확인 값이 다르면 불일치 안내와 함께 막는다", () => {
    renderDialog();
    fireEvent.change(screen.getByTestId("export-password"), { target: { value: "a".repeat(12) } });
    fireEvent.change(screen.getByTestId("export-password-confirm"), { target: { value: "b".repeat(12) } });
    expect(screen.getByTestId("export-password-mismatch")).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("비밀번호 입력은 20자까지만 받는다", () => {
    renderDialog();
    expect(screen.getByTestId("export-password")).toHaveAttribute("maxLength", "20");
    expect(screen.getByTestId("export-password-confirm")).toHaveAttribute("maxLength", "20");
  });

  it("암호화를 끄면 비밀번호 없이 평문으로 저장한다", async () => {
    const onConfirm = renderDialog();
    fireEvent.click(screen.getByLabelText("파일 암호화 사용"));
    expect(screen.queryByTestId("export-password")).not.toBeInTheDocument();
    fireEvent.click(save());
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0]).toEqual({ fileName: "v-backup.json", encrypted: false, password: "" });
  });
});
