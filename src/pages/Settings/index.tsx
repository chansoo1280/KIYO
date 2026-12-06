import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import BottomTabs from "@/components/BottomTabs";
import Button from "@/components/Button";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

interface SettingsRowProps {
  label: string;
  href: string;
}

const SettingsRowLink = ({ label, href }: SettingsRowProps) => {
  return (
    <Link to={href}>
      <Button
        variant="ghost"
        label={
          <>
            <span className="flex-1 text-left">{label}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </>
        }
        aria-label={label}
        className="w-full justify-between text-left px-4"
      />
    </Link>
  );
};

const Settings = () => {
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader title="설정" />

      <section className="space-y-4">
        <SettingsRowLink label="보안" href="/settings/security" />
        <SettingsRowLink label="파일" href="/settings/file" />
        <SettingsRowLink label="데이터" href="/settings/data" />
        <SettingsRowLink label="화면" href="/settings/display" />
        <SettingsRowLink label="자동완성" href="/settings/autofill" />
        <SettingsRowLink label="앱 정보" href="/settings/about" />
      </section>

      <BottomTabs />
    </PageShell>
  );
};

export default Settings;
