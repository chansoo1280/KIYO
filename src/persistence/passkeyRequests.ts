import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import type { PluginListenerHandle } from "@capacitor/core";
import { KiyoPasskey, type PasskeyFailure, type PasskeyIndex, type PasskeyRequest, type PasskeyResult } from "@/plugins/kiyopasskey";
import { generatePasskeyMaterial, signPasskeyAssertion } from "@/crypto/passkeyCrypto";
import { recordError } from "@/errorLog";
import { fileTable } from "@/database/fileTable";
import { boundedBridge, resolvePasskeyHandoff } from "@/persistence/passkeyHandoff";
import { commitPasskey } from "@/persistence/passkeyVault";
import { vaultRequestSignal, withVaultWrite } from "@/persistence/vaultWriteQueue";
import { useSessionStore } from "@/store/sessionStore";
import { usePasskeySyncStore } from "@/store/passkeySyncStore";
import { useAccountStore } from "@/store/accountStore";
import { isPasskeyEnabledForFile, useSettingsStore } from "@/store/settingsStore";

export type PasskeyProgress = "waiting" | "creating" | "signing" | "unlocking" | null;
interface Callbacks {
  progress: (value: PasskeyProgress) => void;
  notice: (text: string | null) => void;
  needsAuth: () => void;
}

const messages: Record<PasskeyFailure, string> = {
  duplicate: "이미 저장된 패스키입니다.",
  locked: "볼트가 잠겼습니다. 잠금을 푼 뒤 다시 시도해 주십시오.",
  vaultChanged: "열린 볼트가 바뀌었습니다. 다시 시도해 주십시오.",
  noPin: "패스키를 쓰려면 볼트에 PIN을 설정해 주십시오.",
  noVault: "패스키를 쓰려면 볼트를 먼저 열어 주십시오.",
  disabled: "이 볼트의 패스키 사용이 꺼져 있습니다.",
  noCredential: "이 사이트에서 사용할 패스키가 없습니다.",
  cancelled: "패스키 요청이 취소되었습니다.",
  timeout: "요청 시간이 지났습니다. 다시 시도해 주십시오.",
  saveFailed: "패스키를 저장하지 못했습니다.",
  signFailed: "패스키로 로그인하지 못했습니다.",
  invalidRequest: "패스키 요청을 처리하지 못했습니다.",
};

interface Pending {
  request: PasskeyRequest;
  file: string;
  epoch: string;
  deadline: number;
  timer: number;
  running: boolean;
  waiting: boolean;
  paused: boolean;
  delivering: boolean;
  responseResolved: boolean;
  handoffStarted: boolean;
  terminalOutcome: Promise<"completed" | "rejected">;
  confirmOutcome: (outcome: "completed" | "rejected") => void;
  cancelled: boolean;
  candidate?: string;
}

function failureFor(state: PasskeyIndex["state"]): PasskeyFailure | null {
  if (state === "off") return "disabled";
  if (state === "noPin") return "noPin";
  if (state === "noVault") return "noVault";
  return null;
}

const unlocked = () => {
  const session = useSessionStore.getState();
  return session.initialized && session.cryptoKey !== null && session.salt !== null;
};
const credentials = () => useAccountStore.getState().accounts.flatMap((a) => a.passkeys ?? []);
const enabled = (file: string | null) => isPasskeyEnabledForFile(useSettingsStore.getState(), file);

export function startPasskeyRequests(callbacks: Callbacks): { stop: () => void; cancel: () => void } {
  if (Capacitor.getPlatform() !== "android") return { stop() {}, cancel() {} };

  let live = true;
  let supported = false;
  let initializing = false;
  usePasskeySyncStore.setState({ phase: "pending" });
  let file = useSessionStore.getState().activeFileName;
  let epoch = crypto.randomUUID();
  let current: Pending | null = null;
  let lastFinished: string | null = null;
  let dirty = false;
  let refreshing = false;
  let revision = 0;
  const listeners: PluginListenerHandle[] = [];

  const report = (code: PasskeyFailure) => { if (live) callbacks.notice(messages[code]); };
  const settle = (p: Pending) => {
    window.clearTimeout(p.timer);
    if (current !== p) return;
    lastFinished = p.request.id;
    current = null;
    if (live) callbacks.progress(null);
    schedule();
  };

  const fail = async (id: string, code: PasskeyFailure) => {
    report(code);
    if (code === "saveFailed" || code === "signFailed" || code === "invalidRequest") {
      recordError({ errorCode: "PASSKEY_" + code.toUpperCase() }, "passkey");
    }
    await boundedBridge(() => KiyoPasskey.failRequest({ id, code }));
  };

  function cancelPending(p: Pending, code: PasskeyFailure, missing = false) {
    if (p.cancelled || p.responseResolved) return;
    p.cancelled = true;
    if (p.request.kind !== "create" || !p.handoffStarted) p.confirmOutcome("rejected");
    if (!p.handoffStarted) report(code);
    if (!p.running) settle(p);
    if (missing) {
      if (p.handoffStarted && !p.delivering) report(code);
      return;
    }
    const work = boundedBridge(() => code === "cancelled"
      ? KiyoPasskey.cancelRequest({ id: p.request.id })
      : KiyoPasskey.failRequest({ id: p.request.id, code }));
    void work.then((result) => {
      if (result?.outcome === "rejected" || result?.outcome === "completed") {
        p.confirmOutcome(result.outcome);
        if (result.outcome === "rejected" && p.handoffStarted) report(code);
      }
    });
  }

  function pauseForLock(p: Pending) {
    if (p.running && !p.handoffStarted) p.paused = true;
    else if (p.running) cancelPending(p, "locked");
  }

  function resumeAfterLock(p: Pending) {
    p.running = false;
    p.paused = false;
    p.candidate = undefined;
    schedule();
  }

  function schedule() {
    if (!live || !supported || !useSessionStore.persist.hasHydrated()) return;
    dirty = true;
    revision++;
    if (!refreshing) void pump();
  }

  async function refresh() {
    const at = revision;
    const name = file;
    const selectedEpoch = epoch;
    const disk = name ? await fileTable.getFileRecord(name).catch((error: unknown) => {
      if (live && at === revision) usePasskeySyncStore.setState({ phase: "failed" });
      throw error;
    }) : null;
    if (!live || at !== revision) return;
    const state: PasskeyIndex["state"] = !disk ? "noVault" : !enabled(name) ? "off" : !disk.encrypted ? "noPin" : "ready";
    const open = state === "ready" && unlocked();
    const candidate = current?.candidate;
    const entries = open ? credentials().filter((p) => p.id !== candidate).map(({ rpId, id, userName }) => ({ rpId, id, userName })) : [];
    const published = await boundedBridge(() => KiyoPasskey.publishVaultState({ state, open, epoch: selectedEpoch, entries }));
    if (!live || at !== revision) return;
    if (!published?.accepted) {
      usePasskeySyncStore.setState({ phase: "failed" });
      if (current) cancelPending(current, "invalidRequest");
      else report("invalidRequest");
      return;
    }
    if (usePasskeySyncStore.getState().phase !== "synced") usePasskeySyncStore.setState({ phase: "synced" });

    const pending = await boundedBridge(() => KiyoPasskey.getPendingRequest());
    if (!pending) throw new Error("PASSKEY_REQUEST_UNAVAILABLE");
    const { request } = pending;
    if (!live || at !== revision) return;
    if (current && (!request || request.id !== current.request.id)) {
      if (!current.delivering && !current.responseResolved) cancelPending(current, "cancelled", true);
      if (current) return;
    }
    if (!request || request.id === lastFinished) return;
    if (current?.cancelled || current?.running) return;
    const cause = failureFor(state);
    if (!name || cause || request.epoch !== selectedEpoch || request.remainingMs <= 0) {
      lastFinished = request.id;
      await fail(request.id, cause ?? (!name ? "noVault" : request.remainingMs <= 0 ? "timeout" : "vaultChanged"));
      return;
    }
    if (!current) {
      const deadline = performance.now() + Math.min(request.remainingMs, 120_000);
      let confirmOutcome!: (outcome: "completed" | "rejected") => void;
      const terminalOutcome = new Promise<"completed" | "rejected">((resolve) => { confirmOutcome = resolve; });
      const context: Pending = {
        request, file: name, epoch: selectedEpoch, deadline,
        timer: window.setTimeout(() => {
          if (current === context) cancelPending(context, "timeout");
        }, Math.max(0, deadline - performance.now())),
        running: false, waiting: false, paused: false, delivering: false, responseResolved: false, handoffStarted: false, cancelled: false, terminalOutcome, confirmOutcome,
      };
      current = context;
      callbacks.notice(null);
    }
    if (!open && !current.waiting) {
      current.waiting = true;
      callbacks.progress("waiting");
      callbacks.needsAuth();
    }
    if (open && !current.running) {
      const p = current;
      p.running = true;
      p.waiting = false;
      void run(p);
    }
  }

  async function pump() {
    refreshing = true;
    try {
      while (live && dirty) {
        dirty = false;
        try { await refresh(); }
        catch {
          if (current) cancelPending(current, "invalidRequest");
          else report("invalidRequest");
        }
      }
    } finally { refreshing = false; }
  }

  async function run(p: Pending) {
    const request = p.request;
    const key = useSessionStore.getState().cryptoKey;
    const signal = vaultRequestSignal();
    const valid = () => !p.cancelled && !p.paused && current === p && !signal.aborted &&
      file === p.file && p.epoch === epoch && enabled(p.file) && unlocked() &&
      useSessionStore.getState().cryptoKey === key && performance.now() < p.deadline;
    const abort = () => {
      if (file === p.file) pauseForLock(p);
      else cancelPending(p, "vaultChanged");
    };
    signal.addEventListener("abort", abort, { once: true });
    const complete = { id: request.id, epoch: p.epoch };
    const deliver = async (fn: () => Promise<PasskeyResult>) => {
      if (!valid()) return false;
      p.delivering = true;
      p.handoffStarted = true;
      try {
        const outcome = await resolvePasskeyHandoff(KiyoPasskey, request.id, p.deadline, fn, p.terminalOutcome);
        p.responseResolved = outcome !== "rejected";
        if (outcome === "unknown") {
          if (live) callbacks.notice(request.kind === "create"
            ? "볼트에는 패스키가 저장되어 있지만 사이트 등록 여부를 확인하지 못했습니다."
            : "패스키 응답 결과를 확인하지 못했습니다. 다시 시도해 주십시오.");
          recordError({ errorCode: "PASSKEY_RESULT_UNKNOWN" }, "passkey");
          return request.kind === "create";
        }
        return outcome === "completed";
      } finally {
        p.delivering = false;
      }
    };

    try {
      if (!key || !valid()) throw new Error("PASSKEY_NOT_READY");
      callbacks.progress(request.kind === "create" ? "creating" : request.kind === "get" ? "signing" : "unlocking");
      if (request.kind === "create") {
        if (credentials().some((c) => c.rpId === request.rpId && request.excludedIds.includes(c.id))) {
          await fail(request.id, "duplicate");
          return;
        }
        const material = await generatePasskeyMaterial();
        if (!valid()) throw new Error("PASSKEY_NOT_READY");
        p.candidate = material.id;
        await commitPasskey({
          fileName: p.file, cryptoKey: key,
          passkey: {
            id: material.id, privateKey: material.privateKey, rpId: request.rpId, rpName: request.rpName,
            userHandle: request.userHandle, userName: request.userName, createdAt: Date.now(),
          },
          isValid: valid,
          deliver: async (writeSignal) => {
            const onAbort = () => pauseForLock(p);
            writeSignal.addEventListener("abort", onAbort, { once: true });
            try {
              if (writeSignal.aborted) return false;
              return await deliver(() => KiyoPasskey.completeCreate({
                ...complete, credentialId: material.id, publicX: material.publicKey.x, publicY: material.publicKey.y,
              }));
            } finally {
              writeSignal.removeEventListener("abort", onAbort);
            }
          },
        });
      } else {
        await withVaultWrite(async () => {
          if (!valid()) throw new Error("PASSKEY_NOT_READY");
          if (request.kind === "get") {
            const select = () => credentials().filter((c) => c.rpId === request.rpId && c.id === request.credentialId);
            const selected = select();
            if (selected.length !== 1) {
              void fail(request.id, "noCredential");
              return;
            }
            const chosen = selected[0];
            const signature = await signPasskeyAssertion(chosen, request.rpId, request.signatureBase);
            const latest = select();
            if (latest.length !== 1 || latest[0].privateKey !== chosen.privateKey || latest[0].userHandle !== chosen.userHandle) {
              void fail(request.id, "noCredential");
              return;
            }
            if (!await deliver(() => KiyoPasskey.completeGet({ ...complete, userHandle: chosen.userHandle, signature }))) {
              throw new Error("PASSKEY_REJECTED");
            }
          } else {
            if (!await deliver(() => KiyoPasskey.completeUnlock(complete))) throw new Error("PASSKEY_REJECTED");
          }
        }, false);
      }
    } catch (error) {
      if (error instanceof Error && error.message === "PASSKEY_ROLLBACK_FAILED") p.paused = false;
      if (!p.cancelled && !p.paused && !p.responseResolved) await fail(request.id, valid() ? request.kind === "create" ? "saveFailed" : request.kind === "get" ? "signFailed" : "invalidRequest" : "cancelled");
    } finally {
      signal.removeEventListener("abort", abort);
      if (live && p.paused && !p.cancelled && current === p) resumeAfterLock(p);
      else settle(p);
    }
  }

  const removeSession = useSessionStore.subscribe((next, prev) => {
    const rekeyed = prev.cryptoKey !== null && next.cryptoKey !== null && prev.cryptoKey !== next.cryptoKey;
    if (next.activeFileName !== file || rekeyed) {
      usePasskeySyncStore.setState({ phase: "pending" });
      file = next.activeFileName;
      epoch = crypto.randomUUID();
      if (current) cancelPending(current, "vaultChanged");
    } else if (prev.cryptoKey && !next.cryptoKey && current) {
      pauseForLock(current);
    }
    if (next.activeFileName !== prev.activeFileName || next.cryptoKey !== prev.cryptoKey || next.initialized !== prev.initialized) schedule();
  });
  const removeAccounts = useAccountStore.subscribe((next, prev) => {
    if (next.accounts !== prev.accounts) schedule();
  });
  const removeSettings = useSettingsStore.subscribe((next, prev) => {
    if (next.passkeyDisabledFiles === prev.passkeyDisabledFiles) return;
    usePasskeySyncStore.setState({ phase: "pending" });
    if (current && !enabled(file)) cancelPending(current, "disabled");
    schedule();
  });

  const removeRetry = usePasskeySyncStore.subscribe((next, prev) => {
    if (next.revision === prev.revision) return;
    if (supported) schedule();
    else void initialize();
  });
  const attach = async (listener: Promise<PluginListenerHandle>) => {
    try {
      const handle = await listener;
      if (live) listeners.push(handle);
      else await handle.remove();
    } catch { /* 지원하지 않는 브리지에서는 아무 일도 하지 않는다. */ }
  };

  async function initialize() {
    if (!live || initializing || supported) return;
    initializing = true;
    try {
      const status = await boundedBridge(() => KiyoPasskey.getStatus());
      if (!live) return;
      if (!status) { usePasskeySyncStore.setState({ phase: "failed" }); return; }
      if (!status.supported) return;
      supported = true;
      if (!useSessionStore.persist.hasHydrated()) {
        const unsubscribe = useSessionStore.persist.onFinishHydration(schedule);
        listeners.push({ remove: async () => unsubscribe() });
      }
      await Promise.all([
        attach(KiyoPasskey.addListener("passkeyRequest", schedule)),
        attach(App.addListener("appStateChange", ({ isActive }) => { if (isActive) schedule(); })),
      ]);
      schedule();
    } catch {
      if (live) usePasskeySyncStore.setState({ phase: "failed" });
    } finally { initializing = false; }
  }
  void initialize();

  return {
    cancel() { if (current) cancelPending(current, "cancelled"); },
    stop() {
      live = false;
      if (current) cancelPending(current, "cancelled");
      removeSession();
      removeAccounts();
      removeSettings();
      removeRetry();
      for (const handle of listeners) void handle.remove().catch(() => undefined);
    },
  };
}
