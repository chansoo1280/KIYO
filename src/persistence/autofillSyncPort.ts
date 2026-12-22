export type AutofillSyncTrigger = "open" | "change" | "manual";

export type AutofillSyncHandler = (trigger: AutofillSyncTrigger) => void;

let handler: AutofillSyncHandler | null = null;

export function registerAutofillSyncHandler(fn: AutofillSyncHandler): void {
  handler = fn;
}

export function requestAutofillSync(trigger: AutofillSyncTrigger): void {
  handler?.(trigger);
}
