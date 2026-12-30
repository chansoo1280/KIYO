import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { useNavigate } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import Button from "@/components/Button";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { APP_PASSKEY_FAQ, FAQ_ITEMS, PASSKEY_FAQ } from "@/pages/Settings/guideFaq";

export function GuidePage() {
  const status = usePasskeyStatus();
  const items = status?.supported ? [...FAQ_ITEMS, PASSKEY_FAQ, APP_PASSKEY_FAQ] : FAQ_ITEMS;
  const navigate = useNavigate();
  useFileAuthGuard();
  return (
    <PageShell maxWidth="lg">
      <PageHeader
        title="사용자 가이드"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <SettingsSection>
        <SettingsRow label="앱 소개">
          <Button variant="ghost" label="보기" aria-label="앱 소개 보기" onClick={() => navigate("/onboarding?from=settings")} />
        </SettingsRow>
      </SettingsSection>
      <section aria-labelledby="guide-faq-title" className="flex flex-col gap-2 text-left">
        <h2 id="guide-faq-title" className="!m-0 !text-sm !font-semibold text-[var(--color-text)]">
          자주 묻는 질문
        </h2>
        <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]">
          {items.map(({ question, answer }) => (
            <li key={question}>
              <details className="group">
                <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-[var(--color-text-h)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
                  <span className="min-w-0 break-keep">{question}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="flex flex-col gap-2 break-keep px-4 pb-4 text-sm leading-relaxed text-[var(--color-text)]">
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
