import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { useId, type ReactNode } from "react";
import { ChevronRight, Lock, FolderOpen, Copy, Settings2, KeyRound, FileText, ShieldCheck, Fingerprint, Heart, ExternalLink, type LucideIcon } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Link } from "react-router-dom";
import BottomTabs from "@/components/BottomTabs";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { DEVELOPER_SPONSOR_URL } from "@/constants/contact";

interface SettingsRowLinkProps {
  label: string;
  href: string;
  hint?: string;
  icon: LucideIcon;
  external?: boolean;
}

const SettingsRowLink = ({ label, href, hint, icon: Icon, external = false }: SettingsRowLinkProps) => {
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const TrailingIcon = external ? ExternalLink : ChevronRight;
  const attributes = {
    "aria-labelledby": labelId,
    "aria-describedby": hint ? hintId : undefined,
    className: "flex w-full items-center justify-between gap-3 px-1 py-3 min-h-[53px] text-left text-sm font-semibold text-[var(--color-text-h)] transition-[background-color] hover:bg-[var(--color-code-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-inset",
  };
  const content = (
    <>
      <Icon size={19} className="shrink-0 text-[var(--color-text)]" aria-hidden="true" /><span className="min-w-0 flex-1"><span id={labelId} className="block">{label}</span>
      {hint && <span id={hintId} className="mt-1 block text-xs font-normal text-[var(--color-text)]">{hint}</span>}</span>
      <TrailingIcon className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
    </>
  );
  return external
    ? <a {...attributes} href={href} target="_blank" rel="noopener noreferrer">{content}</a>
    : <Link {...attributes} to={href}>{content}</Link>;
};

const SettingsGroup = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-sm font-semibold text-[var(--color-text)]">{title}</h2>
    <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] px-3">
      {children}
    </div>
  </section>
);
const Settings = () => {
  useFileAuthGuard();
  const passkeyStatus = usePasskeyStatus();
  const platform = Capacitor.getPlatform();
  const autofillHint = platform === "android" ? undefined : (platform === "ios" ? "iOS 시스템 연동 검증 전" : "Android에서만 사용 가능");

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader title="설정" />

      <nav aria-label="설정 목록" className="space-y-4">
        <SettingsGroup title="볼트와 보안">
          <SettingsRowLink label="잠금·인증" href="/settings/security" icon={Lock} />
          <SettingsRowLink label="파일 관리" href="/settings/file" icon={FolderOpen} />
          <SettingsRowLink label="백업" href="/settings/data" icon={Copy} />
        </SettingsGroup>
        <SettingsGroup title="사용 환경">
          <SettingsRowLink label="화면 표시" href="/settings/display" icon={Settings2} />
          <SettingsRowLink label="비밀번호 자동완성" href="/settings/autofill" hint={autofillHint} icon={KeyRound} />
          {passkeyStatus?.supported && <SettingsRowLink label="패스키" href="/settings/passkey" icon={Fingerprint} />}
        </SettingsGroup>
        <SettingsGroup title="도움말">
          <SettingsRowLink label="사용자 가이드" href="/settings/guide" icon={FileText} />
          <SettingsRowLink label="앱 정보" href="/settings/about" icon={ShieldCheck} />
          {platform !== "ios" && <SettingsRowLink label="개발 후원" href={DEVELOPER_SPONSOR_URL} icon={Heart} external />}
        </SettingsGroup>
      </nav>

      <BottomTabs />
    </PageShell>
  );
};

export default Settings;
