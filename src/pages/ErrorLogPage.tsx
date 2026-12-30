import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import Button from "@/components/Button";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { APP_VERSION } from "@/constants/appVersion";
import { DEVELOPER_EMAIL } from "@/constants/contact";
import {
  clearErrorLog,
  formatReport,
  readErrorLog,
  recordError,
  subscribeErrorLog,
} from "@/errorLog";
import type { ErrorReportEnvironment } from "@/errorLog";
import { toEnvValue } from "@/errorLog/sanitize";
import { KiyoSupport } from "@/plugins/kiyosupport";

const UNKNOWN_ENV: ErrorReportEnvironment = {
  appVersion: APP_VERSION,
  androidVersion: "unknown",
  model: "unknown",
  webViewVersion: "unknown",
};

let snapshotCache: { raw: string | null; entries: ReturnType<typeof readErrorLog> } = {
  raw: null,
  entries: [],
};

function getSnapshot() {
  const entries = readErrorLog();
  const raw = JSON.stringify(entries);
  if (raw !== snapshotCache.raw) snapshotCache = { raw, entries };
  return snapshotCache.entries;
}

export function ErrorLogPage() {
  const navigate = useNavigate();
  const entries = useSyncExternalStore(subscribeErrorLog, getSnapshot);
  const [env, setEnv] = useState<ErrorReportEnvironment>(UNKNOWN_ENV);
  const [confirmClear, setConfirmClear] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    let active = true;
    KiyoSupport.getEnvironment()
      .then((raw) => {
        if (!active) return;
        setEnv({
          appVersion: APP_VERSION,
          androidVersion: toEnvValue(raw.androidVersion),
          model: toEnvValue(raw.model),
          webViewVersion: toEnvValue(raw.webViewVersion),
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const report = useMemo(() => formatReport(entries, env), [entries, env]);
  const isEmpty = entries.length === 0;

  const handleBack = useCallback(() => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/", { replace: true });
  }, [navigate]);

  const handleSend = useCallback(async () => {
    setSendError(null);
    setIsSending(true);
    try {
      await KiyoSupport.sendReport({
        to: DEVELOPER_EMAIL,
        subject: `KIYO 오류 기록 ${APP_VERSION}`,
        body: report,
      });
    } catch (err) {
      recordError(err, "error-report");
      setSendError("메일을 보낼 앱을 찾지 못했습니다.");
    } finally {
      setIsSending(false);
    }
  }, [report]);

  const handleClear = useCallback(() => {
    clearErrorLog();
    setConfirmClear(false);
  }, []);

  return (
    <PageShell maxWidth="lg">
      <PageHeader title="오류 기록" leftActions={<BackButton onClick={handleBack} />} />

      <section className="space-y-4 text-left">
        <p className="text-sm text-[var(--color-text)]">
          이 기록에는 계정이나 파일 내용이 들어 있지 않습니다. 앱에서 난 오류의 종류와 위치만 남습니다.
        </p>

        {isEmpty ? (
          <p className="py-8 text-center text-sm text-[var(--color-text)]">
            기록된 오류가 없습니다.
          </p>
        ) : (
          <pre
            data-testid="error-log-report"
            className="max-h-[50vh] overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-[var(--color-utility-bg)] p-4 text-left font-mono text-xs leading-relaxed text-[var(--color-text)]"
          >
            {report}
          </pre>
        )}

        {sendError && (
          <p role="alert" className="text-sm text-[var(--color-error)]">
            {sendError}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            label="메일로 보내기"
            variant="primary"
            disabled={isEmpty || isSending}
            className="!min-h-[44px]"
            onClick={() => void handleSend()}
          />
          <Button
            label="기록 지우기"
            variant="ghost"
            className="!min-h-[44px] !text-[var(--color-error)]"
            disabled={isEmpty}
            onClick={() => setConfirmClear(true)}
          />
        </div>
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="오류 기록 지우기"
        message="기록된 오류를 모두 삭제하시겠습니까?"
        onClose={() => setConfirmClear(false)}
        onConfirm={handleClear}
        confirmLabel="지우기"
        variant="danger"
      />
    </PageShell>
  );
}

export default ErrorLogPage;
