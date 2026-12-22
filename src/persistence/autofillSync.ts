import { Capacitor } from "@capacitor/core";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import {
  registerAutofillSyncHandler,
  type AutofillSyncTrigger,
} from "@/persistence/autofillSyncPort";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore, type SessionState } from "@/store/sessionStore";
import { isAutofillEnabledForFile, useSettingsStore } from "@/store/settingsStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { recordError } from "@/errorLog";

export interface AutofillSyncResult {
  status: "synced" | "cleared" | "partial" | "authRequired" | "failed" | "unsaved" | "skipped";
  syncedCount: number;
  errorCount: number;
}

const outcome = (
  status: AutofillSyncResult["status"],
  syncedCount = 0,
  errorCount = 0,
): AutofillSyncResult => ({ status, syncedCount, errorCount });

const TRIGGER_RANK: Record<AutofillSyncTrigger, number> = { open: 0, change: 1, manual: 2 };

interface WaitingSync {
  trigger: AutofillSyncTrigger;
  promptAllowed: boolean;
  promise: Promise<AutofillSyncResult>;
}

let tail: Promise<unknown> = Promise.resolve();
let waiting: WaitingSync | null = null;

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = tail.then(task);
  tail = result.catch(() => undefined);
  return result;
}

const isLocked = (session: SessionState): boolean =>
  !session.initialized || (!!session.salt && !session.cryptoKey);

const isEnabledFor = (fileName: string): boolean =>
  isAutofillEnabledForFile(useSettingsStore.getState(), fileName);

function markChangeWaiting(): void {
  const { activeFileName, autofillSource, autofillPending, setAutofillState } =
    useSessionStore.getState();
  if (
    activeFileName &&
    isEnabledFor(activeFileName) &&
    autofillSource === activeFileName &&
    autofillPending === null
  ) {
    setAutofillState({ autofillPending: "waiting" });
  }
}

// 참고: docs/specs/016-autofill-auto-sync/plan.md
export function runAutofillSync(trigger: AutofillSyncTrigger): Promise<AutofillSyncResult> {
  if (Capacitor.getPlatform() !== "android") return Promise.resolve(outcome("skipped"));
  if (trigger === "change") markChangeWaiting();
  if (waiting) {
    if (TRIGGER_RANK[trigger] > TRIGGER_RANK[waiting.trigger]) waiting.trigger = trigger;
    return waiting.promise;
  }
  useSessionStore.getState().setAutofillState({ autofillSyncing: true });
  const entry: WaitingSync = {
    trigger,
    promptAllowed: true,
    promise: enqueue(async () => {
      waiting = null;
      try {
        return await execute(entry.trigger, entry.promptAllowed);
      } finally {
        if (!waiting) useSessionStore.getState().setAutofillState({ autofillSyncing: false });
      }
    }),
  };
  waiting = entry;
  return entry.promise;
}

async function execute(
  trigger: AutofillSyncTrigger,
  promptAllowed: boolean,
): Promise<AutofillSyncResult> {
  const before = useSessionStore.getState();
  const fileName = before.activeFileName;
  if (!fileName || isLocked(before)) return outcome("skipped");

  let isOurService = false;
  if (isEnabledFor(fileName)) {
    try {
      const status = await KiyoAutofill.isAutofillEnabled();
      isOurService = status.enabled && status.isOurService;
    } catch (error) {
      recordError(error, "autofill-sync");
      before.setAutofillState({ autofillPending: "failed" });
      return outcome("failed");
    }
  }

  const session = useSessionStore.getState();
  if (session.activeFileName !== fileName || isLocked(session)) return outcome("skipped");
  const { autofillSource, autofillPending, setAutofillState } = session;
  const enabled = isEnabledFor(fileName);
  const upToDate = autofillSource === fileName && autofillPending === null;
  const promptAuth =
    trigger === "manual" || (promptAllowed && (trigger === "change" || !upToDate || !enabled));

  if (enabled && (isOurService || trigger === "manual")) {
    if (useUnsavedChangesStore.getState().saveFailed) {
      setAutofillState({ autofillPending: "waiting" });
      return outcome("unsaved");
    }
    return deliver(fileName, promptAuth);
  }
  if (autofillSource !== null && (!enabled || autofillSource !== fileName)) {
    return deliver(null, promptAuth);
  }
  if (autofillSource === null && autofillPending !== null) {
    setAutofillState({ autofillPending: null });
  }
  return outcome("skipped");
}

async function deliver(target: string | null, promptAuth: boolean): Promise<AutofillSyncResult> {
  const session = useSessionStore.getState();
  const { activeFileName, autofillSource: previousSource, setAutofillState } = session;
  if (promptAuth) {
    setAutofillState({ autofillSource: previousSource ?? target, autofillPending: "waiting" });
  } else if (previousSource === null) {
    setAutofillState({ autofillSource: target });
  }

  const result = await useAccountStore
    .getState()
    .syncToAutofill({ clear: target === null, promptAuth });

  if (result?.authRequired) {
    if (previousSource === null) setAutofillState({ autofillSource: null });
    if (waiting && promptAuth) waiting.promptAllowed = false;
    return outcome("authRequired");
  }

  const failedIds = result?.failedIds ?? [];
  if (!result || (!result.success && failedIds.length === 0)) {
    setAutofillState({ autofillPending: "failed" });
    return outcome("failed", 0, result?.errorCount ?? 0);
  }

  const after = useSessionStore.getState();
  const stillOpen = after.activeFileName === activeFileName && !isLocked(after);
  setAutofillState({
    autofillSource: target,
    autofillPending: result.success ? null : "failed",
    autofillFailedAccountIds: stillOpen ? failedIds : [],
  });
  after.setLastSyncTime(target === null ? null : Date.now());
  after.setLastSyncedAutofillCount(target === null ? null : result.syncedCount);
  if (target === null) return outcome("cleared");
  return outcome(result.success ? "synced" : "partial", result.syncedCount, result.errorCount);
}

export function clearAutofillOnClose(): Promise<void> {
  if (Capacitor.getPlatform() !== "android") return Promise.resolve();
  return enqueue(async () => {
    const { autofillSource, setAutofillState, setLastSyncTime, setLastSyncedAutofillCount } =
      useSessionStore.getState();
    let cleared = false;
    try {
      cleared = !!(await KiyoAutofill.clearAllAccounts())?.success;
    } catch (error) {
      recordError(error, "autofill-sync");
    }
    if (cleared) {
      setAutofillState({ autofillSource: null, autofillPending: null });
      setLastSyncTime(null);
      setLastSyncedAutofillCount(null);
    } else if (autofillSource !== null) {
      setAutofillState({ autofillPending: "waiting" });
    }
  });
}

registerAutofillSyncHandler((trigger) => {
  void runAutofillSync(trigger);
});
