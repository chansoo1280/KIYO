import { useCallback, useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Fingerprint, Lock } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";
import {
  unlockVault,
  closeDataFile,
  unlockVaultWithBiometric,
} from "@/persistence/vaultPersistence";
import { fileTable } from "@/database/fileTable";
import { KiyoSecureKey } from "@/plugins/kiyosecurekey";
import { lastDeviceStatus, readBiometricKeyExists, readBiometry } from "@/plugins/deviceStatus";
import { MIN_PIN_LENGTH } from "@/crypto/pinStrength";
import { mapError } from "@/utils/mapError";
import { vaultEpoch } from "@/persistence/vaultWriteQueue";
import { recordError } from "@/errorLog";
import Button from "@/components/Button";
import { BackButton } from "@/components/BackButton";
import { Input } from "@/components/inputs";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { ErrorLogLink } from "@/components/ErrorLogLink";
import { consumePendingRoute } from "@/navigation/pendingRoute";
import { isAuthFromVaultList } from "@/navigation/authEntry";
import { MoveFileConfirmDialog } from "@/components/dialogs/MoveFileConfirmDialog";
import {
  FileStorageErrorCode,
  isFileStorageError,
} from "@/database/fileStorage.error";
import {
  getPinLockRemainingMs,
  recordPinFailure,
  resetPinAttempts,
} from "@/security/pinAttemptLimiter";
import { devLog } from "@/utils/devLog";

const isWrongPinError = (err: unknown) =>
  isFileStorageError(err) &&
  (err.code === FileStorageErrorCode.PIN_MISMATCH ||
    err.code === FileStorageErrorCode.INVALID_PIN);

const BIOMETRIC_SYSTEM_CANCELED = 5;
const BIOMETRIC_USER_CANCELED = [10, 13];

const formatRemaining = (ms: number) => {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}초`;
  return seconds === 0 ? `${minutes}분` : `${minutes}분 ${seconds}초`;
};

const Auth = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const fromVaultList = isAuthFromVaultList(location.state);
  const [showMoveConfirm, setShowMoveConfirm] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const { activeFileName: fileName, lockReason } = useSessionStore((state) => state);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [biometryAvailable, setBiometryAvailable] = useState<{ available: boolean; type: string }>(
    () => lastDeviceStatus.biometry ?? { available: false, type: "none" },
  );
  const [showBiometricButton, setShowBiometricButton] = useState(
    () => !!lastDeviceStatus.biometricKeyExists && !!lastDeviceStatus.biometry?.available,
  );
  const [biometricReady, setBiometricReady] = useState(false);
  const [lockRemainingMs, setLockRemainingMs] = useState(() => getPinLockRemainingMs());
  const isPinLocked = lockRemainingMs > 0;
  const busyRef = useRef(false);
  const autoPromptArmedRef = useRef(true);

  useEffect(() => {
    if (!isPinLocked) return;
    const timer = window.setInterval(() => {
      setLockRemainingMs(getPinLockRemainingMs());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPinLocked]);

  useEffect(() => {
    const checkFileAndNavigate = async () => {
      const activeFileName = useSessionStore.getState().activeFileName;
      if (!activeFileName) {
        navigate("/", { replace: true });
        return;
      }
      const { encrypted } = await fileTable.getFileInfo(activeFileName);
      if (!encrypted) {
        navigate("/", { replace: true });
        return;
      }

      if (encrypted) {
        try {
          const bioResult = (await readBiometricKeyExists()) ? await readBiometry() : null;
          if (bioResult?.available) setBiometryAvailable(bioResult);
          setShowBiometricButton(!!bioResult?.available);
          setBiometricReady(!!bioResult?.available);
        } catch (err) {
          setShowBiometricButton(false);
          devLog.warn("Biometric check failed:", err);
        }
      }
    };
    checkFileAndNavigate();
  }, [navigate]);

  const handlePinChange = (value: string) => {
    setPin(value);
    setError("");
  };

  const handleVerifyPin = async () => {
    const remaining = getPinLockRemainingMs();
    if (remaining > 0) {
      setLockRemainingMs(remaining);
      return;
    }

    if (pin.length < MIN_PIN_LENGTH) {
      setError(`PIN은 ${MIN_PIN_LENGTH}자 이상 입력해 주십시오.`);
      return;
    }

    if (!fileName) {
      setError("파일 정보가 없습니다.");
      return;
    }

    busyRef.current = true;
    setIsVerifying(true);
    setError("");

    try {
      const decrypted = await unlockVault(fileName, pin);

      if (!decrypted) {
        setPin("");
        setError("PIN 번호가 올바르지 않습니다.");
        setLockRemainingMs(recordPinFailure());
        return;
      }

      resetPinAttempts();
      navigate(consumePendingRoute("/accounts"), { replace: true });
    } catch (err) {
      devLog.error("PIN verification failed:", err instanceof Error ? err.message : String(err), err);
      recordError(err, "vault-unlock");
      setError(mapError(err));
      if (isWrongPinError(err)) {
        setPin("");
        setLockRemainingMs(recordPinFailure());
      }
    } finally {
      busyRef.current = false;
      setIsVerifying(false);
    }
  };

  const handleBiometricLogin = useCallback(async () => {
    if (busyRef.current) return;
    if (!fileName) {
      setError("파일 정보가 없습니다.");
      return;
    }

    busyRef.current = true;
    setIsVerifying(true);
    setError("");

    try {
      const epoch = vaultEpoch();
      const result = await KiyoSecureKey.unlockKeyWithBiometric();
      await unlockVaultWithBiometric(fileName, epoch, result.key);
      if (useSessionStore.getState().activeFileName !== fileName || !useSessionStore.getState().initialized) return;

      resetPinAttempts();
      setLockRemainingMs(0);
      navigate(consumePendingRoute("/accounts"), { replace: true });
    } catch (err) {
      devLog.warn("Biometric login failed");
      const anyErr = err as { message?: string; data?: { keyCorrupted?: boolean; errorCode?: number } };
      if (anyErr?.data?.errorCode === BIOMETRIC_SYSTEM_CANCELED) {
        autoPromptArmedRef.current = true;
      } else if (anyErr?.data?.keyCorrupted) {
        recordError(err, "biometric");
        setError("저장된 생체인증 키가 손상되었습니다. PIN으로 로그인한 뒤 설정에서 생체인증을 다시 등록해 주십시오.");
      } else {
        if (!BIOMETRIC_USER_CANCELED.includes(anyErr?.data?.errorCode ?? -1)) {
          recordError(err, "biometric");
        }
        setError("생체인증에 실패했습니다. PIN으로 로그인해 주십시오.");
      }
    } finally {
      busyRef.current = false;
      setIsVerifying(false);
    }
  }, [fileName, navigate]);

  useEffect(() => {
    if (!biometricReady) return;
    let disposed = false;
    const tryAutoPrompt = () => {
      if (disposed || !autoPromptArmedRef.current || busyRef.current) return;
      autoPromptArmedRef.current = false;
      void handleBiometricLogin();
    };
    App.getState()
      .then(({ isActive }) => {
        if (isActive) tryAutoPrompt();
      })
      .catch(tryAutoPrompt);
    const listener = App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) tryAutoPrompt();
    });
    return () => {
      disposed = true;
      void listener.then((handle) => handle.remove());
    };
  }, [biometricReady, handleBiometricLogin]);

  const closeAndGoHome = async () => {
    await closeDataFile();
    navigate("/", { state: { selectFile: true } });
  };

  const handleBackToHome = () => {
    if (fromVaultList) {
      void closeAndGoHome();
      return;
    }
    setMoveError(null);
    setShowMoveConfirm(true);
  };

  const handleMoveConfirm = async () => {
    setIsMoving(true);
    setMoveError(null);
    try {
      await closeAndGoHome();
    } catch (err) {
      recordError(err, "vault-close");
      setMoveError(mapError(err));
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <PageShell maxWidth="sm">
    <PageHeader title="잠금 해제" titleTestId="auth-header-title" leftActions={<BackButton onClick={handleBackToHome} ariaLabel="첫 화면으로 돌아가기" />} />

        <section className="mx-auto flex min-h-[min(65svh,540px)] w-full flex-col justify-center">
          <div className="mx-auto mb-5 grid size-20 place-items-center rounded-3xl bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
            <Lock size={38} aria-hidden="true" />
          </div>
          <h2 className="mb-3 break-words text-center text-2xl font-bold text-[var(--color-text-h)]" title={fileName ?? ""}>{fileName}</h2>
          {lockReason === "auto" && (
            <div
              className="mt-4 p-3 rounded-lg border border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] text-sm text-[var(--color-text-h)]"
              role="status"
              data-testid="auto-lock-notice"
            >
              사용하지 않는 동안 보안을 위해 자동으로 잠겼습니다. PIN을 입력해 다시 열어 주십시오.
            </div>
          )}

          <div className="mt-2 text-center">
            <p className="text-xs font-medium text-[var(--color-text)]">
              파일 정보
            </p>
            <p className="sr-only" title={fileName ?? ""}>
              {fileName}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text)]">
              내부 저장소 / Documents
            </p>
          </div>

          {error && (
                      <div
                        className="mt-4 p-3 rounded-lg border border-[var(--color-error)]/20 bg-[var(--color-error)]/10 text-[var(--color-error)] text-sm dark:border-[var(--color-error)]/40 dark:bg-[var(--color-error)]/20 dark:text-[var(--color-error)]"
                        role="alert"
                      >
                        {error}
                      </div>
                    )}

          {isPinLocked && (
            <div
              className="mt-4 p-3 rounded-lg border border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] text-sm text-[var(--color-text-h)]"
              role="status"
              data-testid="pin-lockout"
            >
              PIN을 여러 번 틀렸습니다. {formatRemaining(lockRemainingMs)} 뒤에 다시 시도해 주십시오.
            </div>
          )}

          <div className="mt-4 space-y-4">
            {showBiometricButton && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleBiometricLogin}
                disabled={isVerifying}
                className="!w-full !flex !items-center !justify-center !gap-2 !rounded-full !border !border-[var(--color-border)] !bg-[var(--color-bg)] !px-5 !py-3 !text-sm !font-medium !text-[var(--color-text)] hover:!bg-[var(--color-code-bg)]"
                label={
                  <span className="flex items-center gap-2">
                    <Fingerprint className="h-4 w-4" />
                    {biometryAvailable.type === "face"
                      ? "Face ID로 로그인"
                      : "지문으로 로그인"}
                  </span>
                }
              />
            )}

            <div>
              <label
                htmlFor="pin"
                className="mb-1 block text-left text-sm font-medium text-[var(--color-text)]"
              >
                PIN 번호
              </label>
              <Input
                id="pin"
                size="lg"
                type="password"
                value={pin}
                onChange={(e) => handlePinChange(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleVerifyPin()}
                placeholder="4~20자 PIN"
                maxLength={20}
                autoFocus
              />
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={handleVerifyPin}
              loading={isVerifying}
              disabled={isPinLocked}
              className="!w-full !min-h-[44px] !rounded-lg !bg-[var(--color-action)] !px-5 !py-3 !text-sm !font-semibold !text-white"
              label={isVerifying ? "확인 중..." : "확인"}
            />
          </div>
        </section>
        <ErrorLogLink />

      <MoveFileConfirmDialog
        open={showMoveConfirm}
        onClose={() => setShowMoveConfirm(false)}
        onConfirm={handleMoveConfirm}
        isLoading={isMoving}
        error={moveError}
      />
    </PageShell>
  );
};

export default Auth;
