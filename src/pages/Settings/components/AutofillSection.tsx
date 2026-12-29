import { useState, useEffect, useCallback, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { Link } from "react-router-dom";
import Button from "@/components/Button";
import { ChevronRight, ExternalLink } from "lucide-react";
import { Switch } from "@/components/Switch";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { ChromeAutofillRow } from "@/pages/Settings/components/ChromeAutofillRow";
import {
  KiyoAutofill,
  type AutofillStatus,
  type ChromeAutofillState,
} from "@/plugins/kiyoautofill";
import {
  isActiveAutofillService,
  lastDeviceStatus,
  readAutofillStatus,
  readChromeAutofillStatus,
} from "@/plugins/deviceStatus";
import { selectUnsyncedAccounts } from "@/models/autofillEligibility";
import { runAutofillSync, type AutofillSyncResult } from "@/persistence/autofillSync";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { isAutofillEnabledForFile, useSettingsStore } from "@/store/settingsStore";
import { useAppResume } from "@/hooks/useAppResume";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";

export const AutofillSection: React.FC = () => {
  const [status, setStatus] = useState(() => lastDeviceStatus.autofill);
  const [chromeStatus, setChromeStatus] = useState<ChromeAutofillState>(
    () => lastDeviceStatus.chromeAutofill ?? "notInstalled",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const lastStatusRef = useRef<AutofillStatus | null>(null);

  const accounts = useAccountStore((state) => state.accounts);
  const activeFileName = useSessionStore((state) => state.activeFileName);
  const lastSyncTime = useSessionStore((state) => state.lastSyncTime);
  const accountCount = useSessionStore((state) => state.lastSyncedAutofillCount) ?? 0;
  const autofillSource = useSessionStore((state) => state.autofillSource);
  const autofillPending = useSessionStore((state) => state.autofillPending);
  const autofillSyncing = useSessionStore((state) => state.autofillSyncing);
  const failedAccountIds = useSessionStore((state) => state.autofillFailedAccountIds);
  const autofillEnabled = useSettingsStore((state) =>
    isAutofillEnabledForFile(state, activeFileName),
  );
  const askToSaveLogins = useSettingsStore((state) => state.askToSaveLogins);
  const setAskToSaveLogins = useSettingsStore((state) => state.setAskToSaveLogins);
  const keyboardSuggestions = useSettingsStore((state) => state.keyboardSuggestions);
  const setKeyboardSuggestions = useSettingsStore((state) => state.setKeyboardSuggestions);
  const setAutofillEnabled = useSettingsStore((state) => state.setAutofillEnabled);

  const checkStatus = useCallback(async () => {
    if (Capacitor.getPlatform() !== "android") return;

    setError(null);
    try {
      const statusResult = await readAutofillStatus();
      const becameActive =
        lastStatusRef.current !== null &&
        !isActiveAutofillService(lastStatusRef.current) &&
        isActiveAutofillService(statusResult);
      lastStatusRef.current = statusResult;
      setStatus(statusResult);
      if (becameActive) void runAutofillSync("open");
      if (isActiveAutofillService(statusResult)) {
        setChromeStatus(await readChromeAutofillStatus());
      }
    } catch (err) {
      recordError(err, "autofill-settings");
      setError(mapError(err));
    }
  }, []);

  const requestEnable = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await KiyoAutofill.requestAutofillEnable();
      await checkStatus();
      setMessage("자동완성 설정 화면이 열렸습니다. KIYO 자동완성을 활성화해주세요.");
    } catch (err) {
      recordError(err, "autofill-settings");
      setError(mapError(err));
    } finally {
      setLoading(false);
    }
  }, [checkStatus]);

  const showResult = useCallback((result: AutofillSyncResult) => {
    switch (result.status) {
      case "synced":
        setMessage(`자동완성 계정 ${result.syncedCount}개 동기화 완료`);
        break;
      case "cleared":
        setMessage("자동완성에서 계정을 모두 지웠어요.");
        break;
      case "partial":
        setMessage(`동기화 완료 (${result.errorCount}개 오류)`);
        break;
      case "authRequired":
        setError("인증이 취소되거나 실패했습니다.");
        break;
      case "unsaved":
        setError("아직 저장하지 못한 변경이 있어 동기화하지 않았어요. 먼저 저장해 주세요.");
        break;
      case "failed":
        setMessage("동기화 실패");
        break;
      case "skipped":
        break;
    }
  }, []);

  const runSync = useCallback(
    async (trigger: "manual" | "change") => {
      setSyncing(true);
      setError(null);
      setMessage(null);
      try {
        showResult(await runAutofillSync(trigger));
      } finally {
        setSyncing(false);
      }
    },
    [showResult],
  );

  const openAutofillSettings = useCallback(async () => {
    await KiyoAutofill.requestAutofillEnable();
    await checkStatus();
  }, [checkStatus]);

  const handleAutofillToggle = useCallback(async () => {
    if (!activeFileName) return;
    setAutofillEnabled(activeFileName, !autofillEnabled);
    await runSync("change");
  }, [activeFileName, autofillEnabled, setAutofillEnabled, runSync]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 시 자동완성 상태를 한 번 확인한다
    void checkStatus();
  }, [checkStatus]);

  useAppResume(checkStatus);

  if (Capacitor.getPlatform() !== "android") {
    return (
      <SettingsSection>
        <SettingsRow label="자동완성 서비스">
          <span className="text-xs text-[var(--color-text-muted)]">
            Android에서만 사용 가능
          </span>
        </SettingsRow>
      </SettingsSection>
    );
  }

  const formatTime = (timestamp: number | null) => {
    if (!timestamp) return "동기화된 적 없음";
    const date = new Date(timestamp);
    return date
      .toLocaleString("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
      .replace(/\. /g, ". ")
      .replace(/\.$/, "");
  };

  const checking = status === null && !error;
  const isEnabled = status?.enabled;
  const isOurService = status?.isOurService;

  const unsyncedCount = selectUnsyncedAccounts(accounts, failedAccountIds).length;
  const showPending = !autofillSyncing && !syncing && autofillPending !== null;
  const showLeftover = !autofillEnabled && showPending && autofillSource !== null;

  const feedback = (
    <>
      {error && (
        <div role="alert" className="rounded-lg bg-[var(--color-error-bg)] px-2 py-2 text-left text-sm text-[var(--color-error)]">
          {error}
        </div>
      )}
      {message && (
        <p role="status" data-testid="autofill-sync-message" className="text-left text-sm font-medium break-words text-[var(--color-text)]">{message}</p>
      )}
    </>
  );
  return (
    <SettingsSection>
      <SettingsRow
        label={
          <div className="flex flex-col gap-1 text-left">
            <span className="font-medium">자동완성 사용</span>
            <span className="text-xs text-[var(--color-text-muted)]">
              지금 열린 파일에만 적용돼요. 다른 파일은 따로 켜야 해요.
            </span>
          </div>
        }
      >
        <Switch
          checked={autofillEnabled}
          onChange={() => void handleAutofillToggle()}
          label="자동완성 사용"
        />
      </SettingsRow>
      {showLeftover && (
        <SettingsRow
          label={
            <span className="text-xs text-[var(--color-text-muted)]">
              자동완성에 지우지 못한 계정이 남아 있어요. 인증하면 지워요.
            </span>
          }
        >
          <Button variant="ghost" onClick={() => void runSync("manual")} label="지우기" />
        </SettingsRow>
      )}
      {!autofillEnabled && (error || message) && <div className="px-3 py-2">{feedback}</div>}
      {autofillEnabled && (
        <>
          {status?.saveSupported && (
            <SettingsRow
              label={
                <div className="flex flex-col gap-1 text-left">
                  <span className="font-medium">로그인할 때 저장 물어보기</span>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    다른 앱이나 웹에서 로그인하면 계정을 KIYO에 저장할지 물어봐요.
                  </span>
                </div>
              }
            >
              <Switch
                checked={askToSaveLogins}
                onChange={() => setAskToSaveLogins(!askToSaveLogins)}
                label="로그인할 때 저장 물어보기"
              />
            </SettingsRow>
          )}
          {status?.keyboardSuggestionsSupported && (
            <SettingsRow
              label={
                <div className="flex flex-col gap-1 text-left">
                  <span className="font-medium">키보드 위에 추천 표시</span>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    키보드가 지원하면 추천을 키보드 위에 보여줘요. 추천이 안 보이면 꺼 주세요.
                  </span>
                </div>
              }
            >
              <Switch
                checked={keyboardSuggestions}
                onChange={() => setKeyboardSuggestions(!keyboardSuggestions)}
                label="키보드 위에 추천 표시"
              />
            </SettingsRow>
          )}
          <SettingsRow
            label={
              <div className="flex flex-col gap-1 text-left">
                <span className="font-medium">자동완성 서비스</span>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {checking
                    ? "확인 중..."
                    : isOurService
                    ? "KIYO 자동완성 활성화됨"
                    : isEnabled
                      ? "다른 자동완성 서비스 사용 중"
                      : "자동완성이 비활성화되어 있습니다."}
                </span>
              </div>
            }
          >
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${isEnabled && isOurService ? "bg-[var(--color-success)]" : isEnabled ? "bg-[var(--color-warning)]" : "bg-[var(--color-border)]"}`}
              />
              {isEnabled ? (
                <Button
                  variant="ghost"
                  onClick={openAutofillSettings}
                  disabled={loading}
                  label={<ExternalLink className="h-5 w-5" />}
                  aria-label="설정"
                  className="!h-[44px] !w-[44px] !p-0"
                />
              ) : (
                <Button
                  variant="primary"
                  onClick={requestEnable}
                  loading={loading || checking}
                  disabled={loading || checking}
                  label={loading || checking ? "확인 중..." : "활성화"}
                />
              )}
            </div>
          </SettingsRow>

          {isActiveAutofillService(status) && <ChromeAutofillRow status={chromeStatus} />}

          <SettingsRow
            label={
              <div className="flex flex-col gap-1 text-left">
                <span className="font-medium">저장된 계정 수</span>
                <span className="text-xs text-[var(--color-text-muted)]">
                  KIYO 앱: {accounts.length}개 / 자동완성 DB: {accountCount}개
                </span>
              </div>
            }
          >
            <span className="text-base font-semibold tabular-nums text-[var(--color-text-h)]">
              {accountCount}
            </span>
          </SettingsRow>

          {unsyncedCount > 0 ? (
            <Link
              to="/settings/autofill/unsynced"
              className="block focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
            >
              <SettingsRow label={<span className="font-medium">동기화되지 않는 계정</span>}>
                <span className="flex items-center gap-2">
                  {unsyncedCount}개
                  <ChevronRight
                    className="h-4 w-4 text-[var(--color-text-muted)]"
                    aria-hidden="true"
                  />
                </span>
              </SettingsRow>
            </Link>
          ) : (
            <SettingsRow label={<span className="font-medium">동기화되지 않는 계정</span>}>
              <span className="text-[var(--color-text-muted)]">없음</span>
            </SettingsRow>
          )}

          <SettingsRow
            label={
              <div className="flex flex-col gap-1 text-left">
                <span className="font-medium">마지막 동기화</span>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {formatTime(lastSyncTime)}
                </span>
                {feedback}
                {showPending && (
                  <span className="text-xs text-[var(--color-error)]">
                    {autofillPending === "failed"
                      ? "자동완성에 반영하지 못했어요. '동기화'를 눌러 다시 시도해 주세요."
                      : "아직 자동완성에 반영되지 않은 변경이 있어요. '동기화'를 눌러 인증해 주세요."}
                  </span>
                )}
              </div>
            }
          >
            <Button
              variant="ghost"
              onClick={() => void runSync("manual")}
              loading={syncing}
              disabled={syncing || loading}
              label={syncing ? "동기화 중..." : "동기화"}
            />
          </SettingsRow>
        </>
      )}

    </SettingsSection>
  );
};

export default AutofillSection;
