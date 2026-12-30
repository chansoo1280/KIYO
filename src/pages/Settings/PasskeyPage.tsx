import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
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
import { KiyoPasskey, type PasskeyAppList } from "@/plugins/kiyopasskey";
import { usePasskeySyncStore } from "@/store/passkeySyncStore";
import { useSessionStore } from "@/store/sessionStore";
import { isPasskeyEnabledForFile, useSettingsStore } from "@/store/settingsStore";

const koreanDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return `${year}년 ${month}월 ${day}일`;
};

function SupportedApps({ expiresAt, expired, apps }: PasskeyAppList) {
  const [open, setOpen] = useState(false);
  return (
    <div className="px-1 py-1 text-sm text-[var(--color-text)]">
      <button type="button" aria-expanded={open} aria-controls="passkey-supported-apps" onClick={() => setOpen(!open)}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-md text-left focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
        <span className="min-w-0 flex-1 text-base font-medium text-[var(--color-text-h)]">지원 앱 목록</span>
        <span>{koreanDate(expiresAt)}{expired ? " 만료됨" : "까지"}</span>
        <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <p role={expired ? "alert" : undefined} className={`break-keep pb-2 text-xs ${expired ? "text-[var(--color-error)]" : ""}`}>{expired
        ? "만료되어 앱에서 패스키를 사용할 수 없습니다. KIYO를 업데이트하십시오. 브라우저에서는 계속 사용할 수 있습니다."
        : "만료되면 앱에서 패스키를 사용할 수 없습니다. KIYO를 업데이트하면 갱신됩니다."}</p>
      <ul id="passkey-supported-apps" aria-label="지원 앱" hidden={!open} className="space-y-1.5 pb-2 text-[var(--color-text-h)]">
        {apps.map(app => <li key={app}>{app}</li>)}
      </ul>
    </div>
  );
}

function PasskeySettings({ systemEnabled, appList }: { systemEnabled: boolean | null; appList: PasskeyAppList | null }) {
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
      <SettingsSection>
        <SettingsRow label={<><span className="font-medium">이 볼트에서 패스키 사용</span><small className="block [overflow-wrap:anywhere] text-[var(--color-text)]">{file}</small><span className="mt-1 block text-xs text-[var(--color-text)]">{!unlockedPinVault ? "잠금·인증에서 PIN을 설정하십시오."
          : "꺼도 저장한 패스키는 남습니다."}</span></>}>
          <Switch label="패스키 사용" checked={unlockedPinVault && enabled} disabled={!unlockedPinVault || !file}
            onChange={(next) => {
              const session = useSessionStore.getState();
              if (file && file === session.activeFileName && session.initialized && session.cryptoKey)
                useSettingsStore.getState().setPasskeyEnabled(file, next);
            }} />
        </SettingsRow>
      </SettingsSection>
        {phase === "pending" && <p aria-live="polite" className="text-left text-sm text-[var(--color-text)]">설정을 반영 중입니다.</p>}
        {phase === "failed" && <div className="space-y-2 text-left">
          <p role="alert" className="text-sm text-[var(--color-error)]">Android 선택 창에 반영됐는지 확인할 수 없습니다. 이전 항목이 남아 보일 수 있습니다.</p>
          <Button variant="ghost" label="반영 다시 시도" onClick={() => usePasskeySyncStore.getState().retry()} />
        </div>}
      <SettingsSection>
        <SettingsRow label={<><span>Android 패스키 저장소</span><p role="status" aria-label="Android 저장소 상태" className="mt-1 text-xs text-[var(--color-text)]">{systemEnabled === null ? "상태를 확인할 수 없습니다."
          : systemEnabled ? "KIYO가 켜져 있습니다." : "KIYO가 꺼져 있습니다."}</p></>}>
          <Button variant="ghost" label="Android 설정 열기" onClick={openSystem} />
        </SettingsRow>
      </SettingsSection>
        {error && <p role="alert" className="text-left text-sm text-[var(--color-error)]">설정을 열지 못했습니다. 기기의 설정에서 패스키 저장소를 확인하십시오.</p>}
      <SettingsSection>
        {appList && <SupportedApps {...appList} />}
        <SettingsRow label="미지원 앱">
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
  return <PasskeySettings systemEnabled={status.enabled} appList={status.appList ?? null} />;
}
