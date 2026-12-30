import { useState, useCallback, useEffect } from "react";
import type { AutoLockTimeout } from "@/store/settingsStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useSessionStore } from "@/store/sessionStore";
import { fileTable } from "@/database/fileTable";
import { changePin } from "@/persistence/vaultPersistence";
import { ModalOverlay } from "@/components/dialogs/ModalOverlay";
import Button from "@/components/Button";
import { Switch } from "@/components/Switch";
import { Input } from "@/components/inputs";
import { Pencil, KeyRound } from "lucide-react";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { PinChangeDialog } from "./PinChangeDialog";
import {
  deleteBiometricKey,
  lastDeviceStatus,
  readBiometricKeyExists,
  readBiometry,
  storeBiometricKey,
} from "@/plugins/deviceStatus";
import { exportKey } from "@/crypto/encryption";
import { toBase64 } from "@/crypto/crypto.utils";
import { devLog } from "@/utils/devLog";
import { recordError } from "@/errorLog";

const AUTO_LOCK_NEEDS_PIN = "자동잠금은 PIN을 설정한 파일에서만 쓸 수 있습니다. 위의 PIN 버튼으로 PIN을 먼저 설정하십시오.";
const BIOMETRIC_RENEWED = "PIN이 변경되었습니다. 생체인증도 새 PIN에 맞게 다시 등록했습니다.";
const BIOMETRIC_TURNED_OFF = "PIN이 변경되었습니다. 생체인증을 확인하지 못해 껐습니다. 쓰려면 위에서 다시 켜 주십시오.";
const BIOMETRIC_STALE = "PIN이 변경되었습니다. 생체인증을 다시 등록하지 못했습니다. 생체인증 로그인을 껐다가 다시 켜 주십시오.";

const registerBiometricKey = async (key: CryptoKey) => {
  await storeBiometricKey(toBase64(await exportKey(key)));
};

export function SecuritySection() {
  const [securityMessage, setSecurityMessage] = useState("");
  const [showPinChangeDialog, setShowPinChangeDialog] = useState(false);
  const [showBiometricSetupDialog, setShowBiometricSetupDialog] = useState(false);
  const [biometricKeyExists, setBiometricKeyExists] = useState(() => lastDeviceStatus.biometricKeyExists);
  const { cryptoKey } = useSessionStore();
  const { autoLockTimeout, setAutoLockTimeout } = useSettingsStore();
  const isEncrypted = !!cryptoKey;

  const handlePinChangeClick = () => {
    setSecurityMessage("");
    setShowPinChangeDialog(true);
  };

  const handleAutoLockChange = useCallback((value: string) => {
    if (!isEncrypted) {
      setSecurityMessage(AUTO_LOCK_NEEDS_PIN);
      return;
    }
    setAutoLockTimeout(value as AutoLockTimeout);
    setSecurityMessage(
      value === "none"
        ? "자동잠금이 비활성화되었습니다."
        : `자동잠금: ${value === "1m" ? "1분" : value === "10m" ? "10분" : "30분"}로 설정되었습니다.`,
    );
  }, [isEncrypted, setAutoLockTimeout]);

  const handlePinChange = useCallback(async (newPin: string) => {
    const activeFileName = useSessionStore.getState().activeFileName;
    if (!activeFileName) {
      throw new Error("활성 데이터 파일이 없습니다.");
    }

    const { encrypted } = await fileTable.getFileInfo(activeFileName);
    if (encrypted) {
      if (!cryptoKey) {
        throw new Error("암호화 키 정보가 없습니다.");
      }
      await changePin(activeFileName, newPin);
    } else {
      await changePin(activeFileName, newPin);
    }
    const { encrypted: newEncrypted } = await fileTable.getFileInfo(activeFileName);
    return newEncrypted;
  }, [cryptoKey]);

  const renewBiometricKey = async () => {
    let oldKeyDeleted = true;
    try {
      await deleteBiometricKey();
      setBiometricKeyExists(false);
    } catch (err) {
      oldKeyDeleted = false;
      recordError(err, "biometric");
    }
    try {
      const { cryptoKey: newKey } = useSessionStore.getState();
      if (!newKey) throw new Error("VAULT_NOT_READY");
      await registerBiometricKey(newKey);
      setBiometricKeyExists(true);
      setSecurityMessage(BIOMETRIC_RENEWED);
    } catch (err) {
      devLog.warn("Biometric key renewal failed:", err instanceof Error ? err.message : String(err));
      setSecurityMessage(oldKeyDeleted ? BIOMETRIC_TURNED_OFF : BIOMETRIC_STALE);
    }
  };

  const handlePinChangeConfirm = async (newPin: string) => {
    const hasBiometricKey = isEncrypted && (biometricKeyExists || (await checkBiometricKeyExists()));
    await handlePinChange(newPin);
    setSecurityMessage(isEncrypted ? "PIN이 변경되었습니다." : "PIN이 설정되었습니다. 데이터가 암호화되었습니다.");
    setShowPinChangeDialog(false);
    if (hasBiometricKey) await renewBiometricKey();
  };

  const checkBiometryAvailability = useCallback(async () => {
    try {
      return await readBiometry();
    } catch (err) {
      devLog.warn("Biometry availability check failed:", err instanceof Error ? err.message : String(err), err);
      return { available: false, type: "none" as const };
    }
  }, []);

  const checkBiometricKeyExists = useCallback(async (): Promise<boolean> => {
    try {
      return await readBiometricKeyExists();
    } catch (err) {
      devLog.warn("Biometric key check failed:", err instanceof Error ? err.message : String(err), err);
      return false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const exists = await checkBiometricKeyExists();
      if (mounted) {
        setBiometricKeyExists(exists);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [checkBiometricKeyExists]);

  const handleBiometricToggle = useCallback(async (enabled: boolean) => {
    if (!isEncrypted) {
      setSecurityMessage("암호화된 파일에서만 생체인증을 사용할 수 있습니다.");
      return;
    }

    if (enabled) {
      const bioResult = await checkBiometryAvailability();
      if (!bioResult.available) {
        setSecurityMessage("생체인증 하드웨어가 없거나 등록된 생체정보가 없습니다.");
        return;
      }

      setShowBiometricSetupDialog(true);
    } else {
      try {
        await deleteBiometricKey();
        setBiometricKeyExists(false);
        setSecurityMessage("생체인증이 비활성화되었습니다. 저장된 키가 삭제되었습니다.");
      } catch (err) {
        devLog.error("Failed to delete biometric key:", err instanceof Error ? err.message : String(err), err);
        setSecurityMessage("생체인증 비활성화에 실패했습니다.");
      }
    }
  }, [isEncrypted, checkBiometryAvailability]);

  const handleBiometricSetupConfirm = useCallback(async () => {
    if (!cryptoKey) {
      setSecurityMessage("암호화 키가 없습니다. PIN으로 먼저 잠금 해제하십시오.");
      setShowBiometricSetupDialog(false);
      return;
    }

    const activeFileName = useSessionStore.getState().activeFileName;
    if (!activeFileName) {
      setSecurityMessage("파일 정보가 없습니다.");
      setShowBiometricSetupDialog(false);
      return;
    }

    try {
      await registerBiometricKey(cryptoKey);
      await setBiometricKeyExists(true);
      setSecurityMessage("생체인증이 활성화되었습니다.");
    } catch (err) {
      devLog.error("Biometric setup failed:", err instanceof Error ? err.message : String(err), err);
      setSecurityMessage("생체인증 설정에 실패했습니다.");
    } finally {
      setShowBiometricSetupDialog(false);
    }
  }, [cryptoKey]);

  return (
    <>
      <SettingsSection>
      <SettingsRow label="PIN">
          <Button
            variant="ghost"
            className="size-[44px] !p-0 !bg-[var(--color-utility-bg)]"
            onClick={handlePinChangeClick}
            label={isEncrypted ? <Pencil size={18} aria-hidden="true" /> : <KeyRound size={18} aria-hidden="true" />}
            aria-label={isEncrypted ? "PIN 변경" : "PIN 설정"}
          />
        </SettingsRow>
        <SettingsRow
          label={
            <>
              자동잠금
              {!isEncrypted && (
                <p className="mt-1 text-xs text-[var(--color-text-muted)]" data-testid="autolock-pin-hint">
                  PIN을 설정한 파일에서만 쓸 수 있습니다.
                </p>
              )}
            </>
          }
        >
          <div
            data-testid="autolock-control"
            onClick={() => {
              if (!isEncrypted) {
                setSecurityMessage(AUTO_LOCK_NEEDS_PIN);
              }
            }}
          >
            <Input
              as="select"
              size="sm"
              variant={!isEncrypted ? "disabled" : "default"}
              className={isEncrypted ? "min-h-[44px]" : "min-h-[44px] pointer-events-none"}
              width="108px"
              value={autoLockTimeout}
              onChange={(e) => handleAutoLockChange(e.target.value)}
              disabled={!isEncrypted}
              aria-label="자동잠금 시간 선택"
            >
              <option value="none">미사용</option>
              <option value="1m">1분</option>
              <option value="10m">10분</option>
              <option value="30m">30분</option>
            </Input>
          </div>
        </SettingsRow>
        <SettingsRow
            label={
              <>
                생체인증 로그인
                {!isEncrypted && (
                  <p className="mt-1 text-xs text-[var(--color-text-muted)]" data-testid="biometric-pin-hint">
                    PIN을 설정한 파일에서만 쓸 수 있습니다.
                  </p>
                )}
              </>
            }
          >
            <span className={biometricKeyExists === null ? "invisible" : undefined}>
              <Switch
                label="생체인증 로그인"
                checked={biometricKeyExists ?? false}
                disabled={!isEncrypted}
                onChange={handleBiometricToggle}
              />
            </span>
          </SettingsRow>
      </SettingsSection>
      {securityMessage && (
        <p role="status" className="text-sm font-medium text-[var(--color-text)]">
          {securityMessage}
        </p>
      )}

      <PinChangeDialog
        open={showPinChangeDialog}
        onClose={() => setShowPinChangeDialog(false)}
        onConfirm={handlePinChangeConfirm}
        isEncrypted={isEncrypted}
        fileName={useSessionStore.getState().activeFileName ?? ""}
      />

      {showBiometricSetupDialog && (
        <ModalOverlay
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] p-4"
          labelledBy="biometric-setup-title"
          onClose={() => setShowBiometricSetupDialog(false)}
          closeOnBackdrop={false}
        >
          <div className="w-full max-w-sm max-h-[calc(100dvh-32px)] overflow-y-auto rounded-xl bg-[var(--color-bg)] p-5">
            <h3 id="biometric-setup-title" className="text-lg font-semibold text-[var(--color-text-h)]">
              생체인증 등록
            </h3>
            <p className="mt-2 text-sm text-[var(--color-text)]">
              현재 PIN으로 잠금 해제된 상태에서 생체인증을 등록합니다.
              생체인증 프롬프트가 표시되면 지문 또는 얼굴을 인증해 주십시오.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowBiometricSetupDialog(false)} label="취소" className="min-h-[44px]" />
              <Button variant="primary" onClick={handleBiometricSetupConfirm} label="등록하기" className="min-h-[44px]" />
            </div>
          </div>
        </ModalOverlay>
      )}
    </>
  );
}