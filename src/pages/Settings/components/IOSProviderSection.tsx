import { useCallback, useEffect, useState } from "react";
import { KiyoIOSProvider, type IOSProviderStatus } from "@/plugins/kiyoiosprovider";
import { useSessionStore } from "@/store/sessionStore";
import { useAppResume } from "@/hooks/useAppResume";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import Button from "@/components/Button";
import { PinConfirmDialog } from "./PinConfirmDialog";

const unavailable: IOSProviderStatus = { available: false, enabled: false, osEnabled: false };
const passkeyNotice = "iOS에서는 패스키를 사용할 수 없습니다. 백업에 포함된 패스키는 그대로 보존됩니다.";
export function IOSProviderSection() {
  const { activeFileName, cryptoKey } = useSessionStore();
  const [status, setStatus] = useState(unavailable);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = useCallback(() => {
    if (activeFileName) void KiyoIOSProvider.getStatus({ name: activeFileName }).then(setStatus, () => setStatus(unavailable));
  }, [activeFileName]);
  useEffect(refresh, [refresh]);
  useAppResume(refresh);
  const enable = async (pin: string) => {
    if (!activeFileName || !cryptoKey) throw new Error("PIN이 설정된 볼트가 필요합니다.");
    try { await KiyoIOSProvider.enable({ name: activeFileName, pin }); }
    catch { throw new Error("PIN이 올바르지 않거나 공유 저장소를 확인할 수 없습니다."); }
    setConfirm(false);
    refresh();
  };
  const disable = async () => {
    setBusy(true); setError("");
    try { await KiyoIOSProvider.disable(); refresh(); }
    catch { setError("자동완성을 해제하지 못했습니다."); }
    finally { setBusy(false); }
  };
  if (!status.available) return <SettingsSection><SettingsRow label="자동완성 서비스"><span className="text-xs text-[var(--color-text-muted)]">iOS 시스템 자동완성은 개발 검증 중입니다.</span></SettingsRow><p className="text-xs text-[var(--color-text)]">{passkeyNotice}</p></SettingsSection>;
  return <>
    <SettingsSection>
      <p className="text-sm text-[var(--color-text)]">Simulator 개발 검증 전용입니다. 실제 기기 지원은 제공하지 않습니다.</p>
      <p className="text-xs text-[var(--color-text)]">{passkeyNotice}</p>
      <SettingsRow label="현재 암호화 볼트 사용"><Button label={status.enabled ? "해제" : "사용"} disabled={busy || !cryptoKey} onClick={() => status.enabled ? void disable() : setConfirm(true)} /></SettingsRow>
      <SettingsRow label="OS 자동완성 공급자"><span role="status">{status.osEnabled ? "시스템 활성화됨" : "시스템 비활성화됨"}</span></SettingsRow>
      <SettingsRow label="시스템 활성화"><Button label="시스템 공급자 활성화" disabled={!status.enabled || status.osEnabled} onClick={() => void KiyoIOSProvider.requestSystemEnable().then(refresh, () => setError("시스템 활성화 요청에 실패했습니다."))} /></SettingsRow>
      <SettingsRow label="시스템 설정"><Button label="설정 열기" onClick={() => void KiyoIOSProvider.openSettings().catch(() => setError("시스템 설정을 열 수 없습니다."))} /></SettingsRow>
    </SettingsSection>
    {error && <p role="alert">{error}</p>}
    <PinConfirmDialog open={confirm} title="자동완성 볼트 선택" description="이 볼트를 선택해도 자동완성 요청마다 PIN 인증이 필요합니다." onClose={() => setConfirm(false)} onConfirmPin={enable} submitLabel="사용" />
  </>;
}