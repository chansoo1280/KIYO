import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import ossLicenses from "virtual:oss-licenses";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { ChevronDown } from "lucide-react";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import type { OssLicenseData, OssLicenseEntry } from "@/models/ossLicense";

const GROUPS: { group: OssLicenseEntry["group"]; title: string }[] = [
  { group: "app", title: "KIYO" },
  { group: "web", title: "앱 화면 라이브러리" },
  { group: "android", title: "Android 라이브러리" },
  { group: "ios", title: "iOS 라이브러리" },
];

interface OssLicensesPageProps {
  data?: OssLicenseData;
}

export function OssLicensesPage({ data = ossLicenses }: OssLicensesPageProps) {
  const navigate = useNavigate();
  const isIOS = Capacitor.getPlatform() === "ios";

  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg">
      <PageHeader
        title="오픈소스 라이선스"
        leftActions={<BackButton onClick={() => navigate("/settings/about")} />}
      />

      <p className="text-left text-sm text-[var(--color-text)]">
        KIYO는 아래 오픈소스 소프트웨어를 사용합니다. 항목을 누르면 라이선스 전문을 볼 수 있습니다.
      </p>

      {GROUPS.map(({ group, title }) => {
        if ((group === "ios" && !isIOS) || (group === "android" && isIOS)) return null;
        const entries = data.entries.filter((entry) => entry.group === group);
        if (entries.length === 0) return null;
        return (
          <section key={group} aria-label={title} className="space-y-2 text-left">
            <h2 className="!m-0 !text-sm !font-semibold text-[var(--color-text)]">{title}</h2>
            <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]">
              {entries.map((entry) => (
                <li key={`${entry.group}:${entry.name}`}>
                  <details className="group">
                    <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm text-[var(--color-text-h)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        {entry.name}
                        {entry.version && (
                          <span className="ml-1 text-[var(--color-text-muted)]">{entry.version}</span>
                        )}
                      </span>
                      <span className="max-w-[40%] text-right text-xs [overflow-wrap:anywhere] text-[var(--color-text)]">
                        {entry.license}
                      </span>
                      <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-[var(--color-text)] transition-transform group-open:rotate-180" />
                    </summary>
                    <pre className="mx-4 mb-4 max-h-96 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-[var(--color-utility-bg)] p-3 text-left font-mono text-xs leading-relaxed text-[var(--color-text)]">
                      {entry.notice ? `${entry.notice}\n\n` : ""}
                      {data.texts[entry.textId]}
                    </pre>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </PageShell>
  );
}

export default OssLicensesPage;
