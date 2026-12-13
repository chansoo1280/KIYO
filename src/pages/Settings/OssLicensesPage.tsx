import { useNavigate } from "react-router-dom";
import ossLicenses from "virtual:oss-licenses";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import BottomTabs from "@/components/BottomTabs";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import type { OssLicenseData, OssLicenseEntry } from "@/models/ossLicense";

const GROUPS: { group: OssLicenseEntry["group"]; title: string }[] = [
  { group: "app", title: "KIYO" },
  { group: "web", title: "앱 화면 라이브러리" },
  { group: "android", title: "Android 라이브러리" },
];

interface OssLicensesPageProps {
  data?: OssLicenseData;
}

export function OssLicensesPage({ data = ossLicenses }: OssLicensesPageProps) {
  const navigate = useNavigate();

  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title="오픈소스 라이선스"
        leftActions={<BackButton onClick={() => navigate("/settings/about")} />}
      />

      <p className="text-sm text-[var(--color-text-muted)]">
        KIYO는 아래 오픈소스 소프트웨어를 사용합니다. 항목을 누르면 라이선스 전문을 볼 수 있어요.
      </p>

      {GROUPS.map(({ group, title }) => {
        const entries = data.entries.filter((entry) => entry.group === group);
        if (entries.length === 0) return null;
        return (
          <section key={group} aria-label={title} className="space-y-2">
            <h2 className="text-sm font-semibold text-[var(--color-text)]">{title}</h2>
            <ul className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)]">
              {entries.map((entry) => (
                <li key={`${entry.group}:${entry.name}`}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3 text-sm text-[var(--color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]">
                      <span className="min-w-0 break-words">
                        {entry.name}
                        {entry.version && (
                          <span className="ml-1 text-[var(--color-text-muted)]">{entry.version}</span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                        {entry.license}
                      </span>
                    </summary>
                    <pre className="mx-4 mb-4 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--color-code-bg)] p-3 font-mono text-xs leading-relaxed text-[var(--color-text)]">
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

      <BottomTabs />
    </PageShell>
  );
}

export default OssLicensesPage;
