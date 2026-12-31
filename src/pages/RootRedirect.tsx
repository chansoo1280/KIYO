import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SplashScreen } from "@/components/SplashScreen";
import { ErrorScreen } from "@/components/ErrorScreen";
import { useSessionStore } from "@/store/sessionStore";
import { fileTable } from "@/database/fileTable";
import type { ActiveFileInfo } from "@/database/fileTable";
import { adoptIOSVaultRevision } from "@/database/iosFileTable";
import { loadVaultToStores } from "@/persistence/vaultPersistence";
import { requestAutofillSync } from "@/persistence/autofillSyncPort";
import type { KiyoVaultData } from "@/models/vault";
import { consumePendingRoute } from "@/navigation/pendingRoute";
import { useOnboardingStore } from "@/onboarding/onboardingStore";

type Status =
  | { kind: "checking" }
  | { kind: "preloading" }
  | { kind: "redirecting"; target: string }
  | { kind: "error"; error: unknown };

export function RootRedirect() {
  const navigate = useNavigate();
  const activeFileName = useSessionStore((s) => s.activeFileName);
  const cryptoKey = useSessionStore((s) => s.cryptoKey);

  const [status, setStatus] = useState<Status>({ kind: "checking" });
  const [info, setInfo] = useState<ActiveFileInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!activeFileName) {
      const onboarding = useOnboardingStore.getState();
      if (onboarding.status === "done") {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- 활성 파일이 없으면 마운트 직후 바로 홈으로 보낸다
        setInfo(null);
        setStatus({ kind: "redirecting", target: "/home" });
        return;
      }
      let cancelledNoFile = false;
      (async () => {
        try {
          const files = await fileTable.getAllFiles();
          if (cancelledNoFile) return;
          if (files.length > 0) {
            onboarding.endGuide();
            setStatus({ kind: "redirecting", target: "/home" });
            return;
          }
          if (onboarding.status === "intro") {
            setStatus({ kind: "redirecting", target: "/onboarding" });
            return;
          }
          setStatus({ kind: "redirecting", target: "/home" });
        } catch {
          if (cancelledNoFile) return;
          setStatus({ kind: "redirecting", target: "/home" });
        }
      })();
      return () => {
        cancelledNoFile = true;
      };
    }
    if (useOnboardingStore.getState().status !== "done") {
      useOnboardingStore.getState().endGuide();
    }
    (async () => {
      try {
        const result = await fileTable.getFileInfo(activeFileName);
        if (cancelled) return;
        setInfo(result);
      } catch (err) {
        if (cancelled) return;
        setStatus({ kind: "error", error: err });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeFileName]);

  useEffect(() => {
    if (status.kind !== "checking") return;
    if (!info) return;
    if (!info.activeFileName) return;
    if (info.encrypted && cryptoKey === null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 잠긴 암호화 볼트는 불러온 정보로 바로 인증 화면에 보낸다
      setStatus({ kind: "redirecting", target: "/auth" });
      return;
    }
    setStatus({ kind: "preloading" });
  }, [status.kind, info, cryptoKey]);

  useEffect(() => {
    if (status.kind !== "preloading") return;
    let cancelled = false;

    // 결정: docs/decisions/0006-root-preload-timeout-retry.md
    const PRELOAD_TIMEOUT_MS = 3000;
    const runOnce = async (): Promise<
      { ok: true } | { ok: false; error: unknown }
    > => {
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(
          () => reject(new Error("preload timeout")),
          PRELOAD_TIMEOUT_MS,
        );
      });
      try {
        if (!info!.encrypted && info!.activeFileName) adoptIOSVaultRevision(info!.activeFileName, info!.revision);
        await Promise.race([
          loadVaultToStores(info!.fileData as KiyoVaultData),
          timeoutPromise,
        ]);
        if (!info!.encrypted) requestAutofillSync("open");
        return { ok: true };
      } catch (error) {
        return { ok: false, error };
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
    };

    (async () => {
      const first = await runOnce();
      if (cancelled) return;
      if (first.ok) {
        setStatus({ kind: "redirecting", target: "/accounts" });
        return;
      }
      const isRetryable =
        first.error instanceof Error &&
        (first.error.message === "preload timeout" ||
          first.error.message.includes("store not ready"));
      if (!isRetryable) {
        setStatus({ kind: "error", error: first.error });
        return;
      }
      const second = await runOnce();
      if (cancelled) return;
      if (!second.ok) {
        setStatus({ kind: "error", error: second.error });
        return;
      }
      setStatus({ kind: "redirecting", target: "/accounts" });
    })();

    return () => {
      cancelled = true;
    };
  }, [status.kind, info]);

  useEffect(() => {
    if (status.kind !== "redirecting") return;
    const target =
      status.target === "/accounts"
        ? consumePendingRoute("/accounts")
        : status.target;
    navigate(target, { replace: true });
  }, [status, navigate]);

  if (info && !info.activeFileName && activeFileName) {
    return <ErrorScreen variant="stale" missingFileName={activeFileName} />;
  }

  if (status.kind === "error") {
    return <ErrorScreen variant="generic" error={status.error} />;
  }

  return <SplashScreen />;
}

export default RootRedirect;