import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { APP_VERSION } from "@/constants/appVersion";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import BottomTabs from "@/components/BottomTabs";

export function AppInfo() {
  const navigate = useNavigate();

  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title="앱 정보"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />

      <section className="space-y-4">
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[var(--color-text-h)] mb-4">
            앱 정보
          </h2>
          <div className="space-y-3 text-sm text-[var(--color-text)]">
            <div className="flex justify-between">
              <span className="text-[var(--color-text-muted)]">버전</span>
              <span>{APP_VERSION}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-muted)]">개발자</span>
              <span>chansoo1280</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-muted)]">개인정보처리방침</span>
              <a
                href="https://chansoo1280.github.io/KIYO/privacy/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--color-accent)] hover:underline"
              >
                https://chansoo1280.github.io/KIYO/privacy/
              </a>
            </div>
          </div>
        </div>
      </section>

      <BottomTabs />
    </PageShell>
  );
}

export default AppInfo;
