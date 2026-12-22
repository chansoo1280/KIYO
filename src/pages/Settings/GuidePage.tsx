import { useNavigate } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

const FAQ_ITEMS = [
  {
    question: "삼성 인터넷에서 자동완성이 안 돼요",
    answer: [
      "삼성 인터넷에서는 KIYO 자동완성을 쓸 수 없어요.",
      "Chrome 같은 다른 브라우저를 쓰거나, KIYO에서 비밀번호를 복사해 붙여 넣어 주세요. Chrome에서는 Chrome 설정에서 다른 자동완성 서비스를 쓰도록 켜야 할 수 있어요.",
    ],
  },
];

export function GuidePage() {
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
          {FAQ_ITEMS.map(({ question, answer }) => (
            <li key={question}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-6 py-4 text-sm font-medium text-[var(--color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]">
                  <span className="min-w-0 break-keep">{question}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="space-y-2 break-keep px-6 pb-5 text-sm leading-relaxed text-[var(--color-text-muted)]">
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
