import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isKiyoFile } from "@/persistence/vaultEnvelope";
import { openImportedDataFile } from "@/persistence/vaultPersistence";
import { fileTable, type FileListItem } from "@/database/fileTable";
import {
  FileStorageErrorCode,
  isFileStorageError,
} from "@/database/fileStorage.error";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import { deleteVault, setupVaultSession } from "@/persistence/vaultPersistence";
import FileOpenDialog from "@/components/dialogs/FileOpenDialog";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import Button from "@/components/Button";
import { PageShell } from "@/components/PageShell";
import { ErrorLogLink } from "@/components/ErrorLogLink";
import { Lock, LockOpen, FilePlus, FolderOpen, Trash2, ChevronRight, ShieldCheck } from "lucide-react";
import { activatePlaintextVault } from "@/persistence/vaultPersistence";
import { requestAutofillSync } from "@/persistence/autofillSyncPort";
import { devLog } from "@/utils/devLog";
import { useOnboardingStore } from "@/onboarding/onboardingStore";
import { AUTH_FROM_VAULT_LIST } from "@/navigation/authEntry";

const Home = () => {
  const passkeyStatus = usePasskeyStatus();
  const navigate = useNavigate();
  const [showOpenDialog, setShowOpenDialog] = useState(false);
  const [files, setFiles] = useState<FileListItem[]>([]);
  const [pendingDeleteFileName, setPendingDeleteFileName] = useState<
    string | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const refreshFiles = async () => {
    const all = await fileTable.getFileList();
    setFiles(all);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 시 파일 목록을 한 번 불러온다
    refreshFiles();
  }, []);

  const handleSelectFile = async (fileName: string) => {
    useOnboardingStore.getState().endGuide();
    const info = await fileTable.getFileInfo(fileName);
    if (!info.activeFileName) {
      throw new Error(`File not found: ${fileName}`);
    }
    await setupVaultSession({ fileName });
    if (info.encrypted) {
      navigate("/auth", { replace: true, state: { from: AUTH_FROM_VAULT_LIST } });
    } else {
      await activatePlaintextVault(fileName);
      requestAutofillSync("open");
      navigate("/accounts", { replace: true });
    }
  };

  const handleDeleteFile = async (fileName: string) => {
    setPendingDeleteFileName(fileName);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteFileName) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteVault(pendingDeleteFileName);
      await refreshFiles();
      setPendingDeleteFileName(null);
    } catch (error) {
      const isFileErr = isFileStorageError(error);
      if (isFileErr) {
        devLog.error(
          `[Home] 파일 삭제 실패 (${error.code}): ${pendingDeleteFileName}`,
          error.originalError,
        );
      } else {
        devLog.error(
          `[Home] 파일 삭제 실패 (알 수 없는 오류): ${pendingDeleteFileName}`,
          error instanceof Error ? error : new Error(String(error)),
        );
      }
      recordError(error, "vault-delete");
      setDeleteError(mapError(error));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenFile = async ({
    file,
    pin,
    backupPassword,
  }: {
    file: File;
    pin: string;
    backupPassword?: string;
  }) => {
    try {
      const data = await openImportedDataFile(
        await file.text(),
        pin,
        file.name,
        backupPassword,
      );

      if (!isKiyoFile(data)) {
        throw new Error("지원하지 않는 파일 형식입니다.");
      }

      useOnboardingStore.getState().endGuide();
      navigate("/accounts", {
        replace: true,
      });
      setShowOpenDialog(false);
    } catch (error) {
      if (isFileStorageError(error)) {
        switch (error.code) {
          case FileStorageErrorCode.INVALID_FILE_FORMAT:
            if (error.message.includes("JSON")) {
              throw new Error(
                "파일 형식이 올바르지 않습니다. (JSON 파싱 오류)",
                { cause: error },
              );
            }
            throw new Error("지원하지 않는 파일 형식입니다.", { cause: error });
          case FileStorageErrorCode.INVALID_PIN:
            throw new Error("PIN 번호가 올바르지 않습니다.", { cause: error });
          case FileStorageErrorCode.EXPORT_CREDENTIALS_MISMATCH:
          case FileStorageErrorCode.BACKUP_CREDENTIALS_MISMATCH:
          case FileStorageErrorCode.BACKUP_PASSWORD_REQUIRED:
            throw new Error(mapError(error), { cause: error });
          default:
            throw new Error(`파일 열기 실패: ${error.message}`, {
              cause: error,
            });
        }
      }
      throw error;
    }
  };

  return (
    <PageShell maxWidth="lg">
      <header className="flex min-h-[56px] items-center">
        <h1 className="m-0 text-2xl font-semibold text-[var(--color-text-h)]">KIYO</h1>
      </header>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold text-[var(--color-text-h)]">내 볼트</h2>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="primary" label={<><FilePlus className="h-4 w-4" aria-hidden="true" />파일 만들기</>}
            data-testid="create-vault-link" data-guide="create-vault" onClick={() => navigate("/create-vault")} className="min-h-[44px]" />
          <Button type="button" variant="ghost" onClick={() => setShowOpenDialog(true)}
            label={<><FolderOpen className="h-4 w-4" aria-hidden="true" />파일 선택</>} className="min-h-[44px] border border-[var(--color-border)]" />
        </div>
      </section>
      {files.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-[var(--color-text)]">저장된 볼트</h2>
          <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] px-3" data-testid="file-list">
            {files.map((file) => (
              <li key={file.id} className="flex min-h-16 items-center gap-2 py-2" data-testid="file-list-item">
                {file.encrypted ? <Lock size={18} role="img" aria-label="잠금" /> : <LockOpen size={18} role="img" aria-label="잠금 해제됨" />}
                <button type="button" onClick={() => handleSelectFile(file.fileName)}
                  className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                  aria-label={file.fileName + " 선택"}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[var(--color-text-h)]" title={file.fileName}>{file.fileName}</span>
                    <span className="block text-xs">{file.encrypted ? "암호화됨" : "PIN 없음"}</span>
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
                <button type="button" aria-label={file.fileName + " 삭제"} onClick={() => handleDeleteFile(file.fileName)}
                  className="grid size-[44px] shrink-0 place-items-center rounded-lg text-[var(--color-error)] hover:bg-[var(--color-error-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="flex items-center justify-center gap-2 text-xs text-[var(--color-text)]"><ShieldCheck size={16} aria-hidden="true" />볼트는 로컬에 보관됩니다.</p>
      <ErrorLogLink />
      <FileOpenDialog
        showPasskeyNotice={!!passkeyStatus?.supported}
        open={showOpenDialog}
        onClose={() => setShowOpenDialog(false)}
        onConfirm={handleOpenFile}
      />
      <ConfirmDialog
        open={pendingDeleteFileName !== null}
        title="파일 삭제"
        message={
          pendingDeleteFileName
            ? `"${pendingDeleteFileName}" 파일을 삭제하시겠습니까?` + (files.some(f => f.fileName === pendingDeleteFileName && f.encrypted) ? (passkeyStatus?.supported ? " 이 파일에 패스키가 있으면 함께 삭제됩니다." : " 저장된 계정과 로그인 수단도 함께 삭제됩니다.") : "")
            : ""
        }
        confirmLabel="삭제"
        cancelLabel="취소"
        variant="danger"
        isLoading={isDeleting}
        error={deleteError}
        onClose={() => {
          if (!isDeleting) setPendingDeleteFileName(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </PageShell>
  );
};

export default Home;
