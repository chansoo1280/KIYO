import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import BottomTabs from "@/components/BottomTabs";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

interface SettingsRowLinkProps {
  label: string;
  href: string;
}

const SettingsRowLink = ({ label, href }: SettingsRowLinkProps) => {
  return (
    <Link
      to={href}
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-4 text-left text-sm font-semibold text-[var(--color-text-h)] transition hover:bg-[var(--color-code-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
    >
      <span className="flex-1">{label}</span>
      <ChevronRight className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
    </Link>
  );
};

const Settings = () => {
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader title="설정" />

      <nav aria-label="설정 목록" className="space-y-3">
        <SettingsRowLink label="보안" href="/settings/security" />
        <SettingsRowLink label="파일" href="/settings/file" />
        <SettingsRowLink label="데이터" href="/settings/data" />
        <SettingsRowLink label="화면" href="/settings/display" />
        <SettingsRowLink label="자동완성" href="/settings/autofill" />
        <SettingsRowLink label="앱 정보" href="/settings/about" />
      </nav>

      <BottomTabs />
    </PageShell>
  );
};

export default Settings;
