import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Navigate, useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import Button from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { SettingsRow } from "@/components/SettingsRow";
import { SettingsSection } from "@/components/SettingsSection";
import { Switch } from "@/components/Switch";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { KiyoPasskey } from "@/plugins/kiyopasskey";
import { usePasskeySyncStore } from "@/store/passkeySyncStore";
import { useSessionStore } from "@/store/sessionStore";
import { isPasskeyEnabledForFile, useSettingsStore } from "@/store/settingsStore";

function PasskeySettings({ systemEnabled }: { systemEnabled: boolean | null }) {
  useFileAuthGuard();
  const navigate = useNavigate();
  const file = useSessionStore(state => state.activeFileName);
  const unlockedPinVault = useSessionStore(state => !!state.cryptoKey && state.initialized);
  const enabled = useSettingsStore(state => isPasskeyEnabledForFile(state, file));
  const phase = usePasskeySyncStore(state => state.phase);
  const [error, setError] = useState(false);
  const openSystem = async () => {
    try { setError(!(await KiyoPasskey.openSettings()).accepted); }
    catch { setError(true); }
  };
  return (
    <PageShell maxWidth="lg">
      <PageHeader title="패스키" leftActions={<BackButton onClick={() => navigate("/settings")} />} />
      <SettingsSection title="볼트 설정">
        <SettingsRow label={<><span className="font-medium">이 볼트에서 패스키 사용</span><small className="block [overflow-wrap:anywhere] text-[var(--color-text)]">{file}</small><span className="mt-1 block text-xs text-[var(--color-text)]">{!unlockedPinVault ? "잠금·인증에서 PIN을 설정하세요."
          : "꺼도 저장한 패스키는 남아요."}</span></>}>
          <Switch label="패스키 사용" checked={unlockedPinVault && enabled} disabled={!unlockedPinVault || !file}
            onChange={(next) => {
              const session = useSessionStore.getState();
              if (file && file === session.activeFileName && session.initialized && session.cryptoKey)
                useSettingsStore.getState().setPasskeyEnabled(file, next);
            }} />
        </SettingsRow>
      </SettingsSection>
        {phase === "pending" && <p aria-live="polite" className="text-left text-sm text-[var(--color-text)]">설정을 반영하는 중이에요.</p>}
        {phase === "failed" && <div className="space-y-2 text-left">
          <p role="alert" className="text-sm text-[var(--color-error)]">Android 선택 창에 반영됐는지 확인할 수 없어요. 이전 항목이 남아 보일 수 있어요.</p>
          <Button variant="ghost" label="반영 다시 시도" onClick={() => usePasskeySyncStore.getState().retry()} />
        </div>}
      <SettingsSection title="기기 설정">
        <SettingsRow label={<><span>Android 패스키 저장소</span><p role="status" aria-label="Android 저장소 상태" className="mt-1 text-xs text-[var(--color-text)]">{systemEnabled === null ? "상태를 확인할 수 없어요."
          : systemEnabled ? "KIYO가 켜져 있어요." : "KIYO가 꺼져 있어요."}</p></>}>
          <Button variant="ghost" label="Android 설정 열기" onClick={openSystem} />
        </SettingsRow>
      </SettingsSection>
        {error && <p role="alert" className="text-left text-sm text-[var(--color-error)]">설정을 열지 못했어요. 기기의 설정에서 패스키 저장소를 확인하세요.</p>}
      <SettingsSection title="앱 지원">
        <SettingsRow label={<><span>미지원 앱</span><p className="mt-1 text-xs text-[var(--color-text)]">공개 이슈에 민감한 정보는 올리지 마세요.</p></>}>
          <a href="https://github.com/chansoo1280/KIYO/issues/new?template=passkey-app-request.yml"
            target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md px-2 text-sm font-semibold text-[var(--color-text-h)] hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
            지원 앱 추가 요청
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </SettingsRow>
      </SettingsSection>
    </PageShell>
  );
}

export default function PasskeyPage() {
  const status = usePasskeyStatus(true);
  if (status === null) return null;
  if (!status.supported) return <Navigate to="/settings" replace />;
  return <PasskeySettings systemEnabled={status.enabled} />;
}
