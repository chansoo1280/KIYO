import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { useNavigate } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { FAQ_ITEMS, PASSKEY_FAQ } from "@/pages/Settings/guideFaq";

export function GuidePage() {
  const status = usePasskeyStatus();
  const items = status?.supported ? [...FAQ_ITEMS, PASSKEY_FAQ] : FAQ_ITEMS;
  const navigate = useNavigate();
  useFileAuthGuard();
  return (
    <PageShell maxWidth="lg">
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
      <section aria-labelledby="guide-faq-title" className="space-y-2 text-left">
        <h2 id="guide-faq-title" className="text-sm! font-semibold! text-[var(--color-text)]">
          자주 묻는 질문
        </h2>
        <ul className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] shadow-sm">
          {items.map(({ question, answer }) => (
            <li key={question}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-6 py-4 text-sm font-medium text-[var(--color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]">
                  <span className="min-w-0 break-keep">{question}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="flex flex-col gap-2 break-keep px-6 pb-5 text-sm leading-relaxed text-[var(--color-text-muted)]">
                  {answer.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}

export default GuidePage;
