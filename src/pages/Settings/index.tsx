import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { useId } from "react";
import { ChevronRight } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Link } from "react-router-dom";
import BottomTabs from "@/components/BottomTabs";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

interface SettingsRowLinkProps {
  label: string;
  href: string;
  hint?: string;
}

const SettingsRowLink = ({ label, href, hint }: SettingsRowLinkProps) => {
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  return (
    <Link
      to={href}
      aria-labelledby={labelId}
      aria-describedby={hint ? hintId : undefined}
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-4 text-left text-sm font-semibold text-[var(--color-text-h)] transition hover:bg-[var(--color-code-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
    >
      <span id={labelId} className="flex-1">{label}</span>
      {hint && (
        <span id={hintId} className="text-xs font-normal text-[var(--color-text-muted)]">
          {hint}
        </span>
      )}
      <ChevronRight className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
    </Link>
  );
};

const Settings = () => {
  useFileAuthGuard();
  const passkeyStatus = usePasskeyStatus();
  const autofillHint = Capacitor.getPlatform() === "android" ? undefined : "Android에서만 사용 가능";

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader title="설정" />

      <nav aria-label="설정 목록" className="space-y-3">
        <SettingsRowLink label="잠금·인증" href="/settings/security" />
        <SettingsRowLink label="파일 관리" href="/settings/file" />
        <SettingsRowLink label="백업/복원" href="/settings/data" />
        <SettingsRowLink label="화면 표시" href="/settings/display" />
        <SettingsRowLink label="비밀번호 자동완성" href="/settings/autofill" hint={autofillHint} />
        {passkeyStatus?.supported && <SettingsRowLink label="패스키" href="/settings/passkey" />}
        <SettingsRowLink label="사용자 가이드" href="/settings/guide" />
        <SettingsRowLink label="앱 정보" href="/settings/about" />
      </nav>

      <BottomTabs />
    </PageShell>
  );
};

export default Settings;
