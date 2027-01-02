import { useNavigate } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import Button from "@/components/Button";
import { APP_VERSION } from "@/constants/appVersion";
import { DEVELOPER_EMAIL, DEVELOPER_SPONSOR_URL } from "@/constants/contact";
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

      <SettingsSection>
            <SettingsRow label="버전"><span>{APP_VERSION}</span></SettingsRow>
            <SettingsRow label="개발자"><span>김찬수</span></SettingsRow>
            <SettingsRow label="GitHub">
              <a
                href="https://github.com/chansoo1280"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1 text-[var(--color-text-h)] underline underline-offset-2"
              >
                chansoo1280
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </SettingsRow>
            <SettingsRow label="이메일">
              <a
                href={`mailto:${DEVELOPER_EMAIL}`}
                className="inline-flex min-h-[44px] max-w-[min(55vw,260px)] items-center text-right [overflow-wrap:anywhere] text-[var(--color-text-h)] underline underline-offset-2"
              >
                {DEVELOPER_EMAIL}
              </a>
            </SettingsRow>
            <SettingsRow label="개인정보처리방침">
              <a
                href="https://chansoo1280.github.io/KIYO/privacy/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="개인정보처리방침 보기"
                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md px-4 text-sm font-semibold text-[var(--color-text-h)] hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
              >
                보기
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </SettingsRow>
            <SettingsRow label="오픈소스 라이선스">
              <Button
                onClick={() => navigate("/settings/about/licenses")}
                aria-label="오픈소스 라이선스 보기"
                variant="ghost"
                label="보기"
              />
            </SettingsRow>
            {Capacitor.getPlatform() !== "ios" && (
              <SettingsRow label={
                <>
                  <span className="block">개발 후원</span>
                  <span className="mt-1 block text-xs font-normal text-[var(--color-text)]">iOS 앱 출시를 위해 후원을 받고 있습니다.</span>
                </>
              }>
                <a
                  href={DEVELOPER_SPONSOR_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="개발 후원하기"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md px-4 text-sm font-semibold text-[var(--color-text-h)] hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                >
                  후원하기
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </SettingsRow>
            )}
            {hasErrorLog && (
              <SettingsRow label="오류 기록">
                <Button
                  onClick={() => navigate("/error-log")}
                  aria-label="오류 기록 보기"
                  variant="ghost"
                  label="보기"
                />
              </SettingsRow>
            )}
      </SettingsSection>
    </PageShell>
  );
}

export default AppInfo;
