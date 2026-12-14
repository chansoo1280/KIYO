import { useNavigate } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { APP_VERSION } from "@/constants/appVersion";
import { DEVELOPER_EMAIL } from "@/constants/contact";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { useHasErrorLog } from "@/hooks/useHasErrorLog";

export function AppInfo() {
  const navigate = useNavigate();

  useFileAuthGuard();
  const hasErrorLog = useHasErrorLog();

  return (
    <PageShell maxWidth="lg">
      <PageHeader
        title="앱 정보"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />

      <section className="space-y-4">
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-sm">
          <div className="space-y-3 text-sm text-[var(--color-text)]">
            <div className="flex justify-between">
              <span className="text-[var(--color-text-muted)]">버전</span>
              <span>{APP_VERSION}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-muted)]">개발자</span>
              <span>김찬수</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-muted)]">GitHub</span>
              <a
                href="https://github.com/chansoo1280"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--color-accent)] hover:underline"
              >
                chansoo1280
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-muted)]">이메일</span>
              <a
                href={`mailto:${DEVELOPER_EMAIL}`}
                className="text-[var(--color-accent)] hover:underline"
              >
                {DEVELOPER_EMAIL}
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--color-text-muted)]">개인정보처리방침</span>
              <a
                href="https://chansoo1280.github.io/KIYO/privacy/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="개인정보처리방침 보기"
                className="inline-flex items-center justify-center rounded-md border border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
              >
                보기
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--color-text-muted)]">오픈소스 라이선스</span>
              <button
                type="button"
                onClick={() => navigate("/settings/about/licenses")}
                aria-label="오픈소스 라이선스 보기"
                className="inline-flex items-center justify-center rounded-md border border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
              >
                보기
              </button>
            </div>
            {hasErrorLog && (
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-text-muted)]">오류 기록</span>
                <button
                  type="button"
                  onClick={() => navigate("/error-log")}
                  aria-label="오류 기록 보기"
                  className="inline-flex items-center justify-center rounded-md border border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
                >
                  보기
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </PageShell>
  );
}

export default AppInfo;
