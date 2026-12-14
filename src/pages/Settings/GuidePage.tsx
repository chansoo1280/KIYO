import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import BottomTabs from "@/components/BottomTabs";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function GuidePage() {
  const navigate = useNavigate();
  useFileAuthGuard();
  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title="사용자 가이드"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <section className="space-y-4">
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[var(--color-text-muted)]">앱 소개</span>
            <button
              type="button"
              onClick={() => navigate("/onboarding?from=settings")}
              aria-label="앱 소개 보기"
              className="inline-flex items-center justify-center rounded-md border border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
            >
              보기
            </button>
          </div>
        </div>
      </section>
      <BottomTabs />
    </PageShell>
  );
}

export default GuidePage;
