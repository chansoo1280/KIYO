import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isKiyoFile } from "@/persistence/vaultEnvelope";
import { openImportedDataFile } from "@/persistence/vaultPersistence";
import { fileTable, type FileRecord } from "@/database/fileTable";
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
import { DeleteButton } from "@/components/DeleteButton";
import { PageShell } from "@/components/PageShell";
import { ErrorLogLink } from "@/components/ErrorLogLink";
import { Lock, LockOpen, FilePlus, FolderOpen } from "lucide-react";
import { activatePlaintextVault } from "@/persistence/vaultPersistence";
import { requestAutofillSync } from "@/persistence/autofillSyncPort";
import { devLog } from "@/utils/devLog";
import { useOnboardingStore } from "@/onboarding/onboardingStore";
import { AUTH_FROM_VAULT_LIST } from "@/navigation/authEntry";

const Home = () => {
  const passkeyStatus = usePasskeyStatus();
  const navigate = useNavigate();
  const [showOpenDialog, setShowOpenDialog] = useState(false);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [pendingDeleteFileName, setPendingDeleteFileName] = useState<
    string | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const refreshFiles = async () => {
    const all = await fileTable.getAllFiles();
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
      <header className="flex items-center gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-3xl bg-[var(--color-accent)] text-3xl font-bold text-white shadow-sm">
            K
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-[var(--color-accent)]">
              Start
            </p>
            <h1 className="mt-1 text-4xl font-semibold text-[var(--color-text-h)]">
              KIYO
            </h1>
          </div>
        </header>

        <section className="rounded-4xl border border-[var(--color-border)] bg-[var(--color-bg)] p-7 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-[var(--color-accent)]">
            Get started
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-[var(--color-text-h)]">
            파일을 선택하세요
          </h2>
          <p className="mt-3 text-sm leading-6 text-[var(--color-text)]">
            새 JSON 파일을 만들거나, 기존 KIYO JSON 파일을 불러올 수 있습니다.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="primary"
              label={<><FilePlus className="h-4 w-4" aria-hidden="true" />파일 생성</>}
              data-testid="create-vault-link"
              data-guide="create-vault"
              onClick={() => navigate("/create-vault")}
              className="rounded-full px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--color-accent)]/80"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowOpenDialog(true)}
              label={<><FolderOpen className="h-4 w-4" aria-hidden="true" />파일 선택</>}
            />
          </div>
        </section>

        {files.length > 0 && (
          <section className="rounded-4xl border border-[var(--color-border)] bg-[var(--color-bg)] p-7 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-[var(--color-accent)]">
              Existing vaults
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-[var(--color-text-h)]">
              기존 파일
            </h2>
            <p className="mt-3 text-sm leading-6 text-[var(--color-text)]">
              기존 볼트를 선택해 활성화하거나 삭제할 수 있습니다.
            </p>
            <ul className="mt-4 flex flex-col gap-2" data-testid="file-list">
              {files.map((file) => {
                return (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] px-4 py-3"
                    data-testid="file-list-item"
                  >
                    {file.encrypted ? (
                      <Lock
                        className="h-4 w-4 text-[var(--color-text-muted)]"
                        aria-label="잠금"
                        aria-hidden={false}
                        role="img"
                      />
                    ) : (
                      <LockOpen
                        className="h-4 w-4 text-[var(--color-text-muted)]"
                        aria-label="잠금 해제됨"
                        aria-hidden={false}
                        role="img"
                      />
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => handleSelectFile(file.fileName)}
                      className="!flex-1 !justify-start !text-left !text-sm !font-medium !text-[var(--color-text-h)]"
                      label={file.fileName}
                      aria-label={`${file.fileName} 선택`}
                    />
                    <DeleteButton
                      onClick={() => handleDeleteFile(file.fileName)}
                      ariaLabel={`${file.fileName} 삭제`}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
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
            ? `"${pendingDeleteFileName}" 파일을 삭제하시겠습니까?` + (files.some(f => f.fileName === pendingDeleteFileName && f.encrypted) ? (passkeyStatus?.supported ? " 이 파일에 패스키가 있으면 함께 삭제돼요." : " 저장된 계정과 로그인 수단도 함께 삭제돼요.") : "")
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
