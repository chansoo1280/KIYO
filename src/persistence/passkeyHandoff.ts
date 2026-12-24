import type { KiyoPasskeyPlugin, PasskeyOutcome, PasskeyResult } from "@/plugins/kiyopasskey";

type Terminal = "completed" | "rejected";
const REPLY_MS = 2_000;

export async function boundedBridge<T>(
  call: () => Promise<T>,
  delay = REPLY_MS,
  terminal?: Promise<T>,
): Promise<T | undefined> {
  let timer: number | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = window.setTimeout(() => resolve(undefined), Math.max(0, delay));
  });
  try {
    return await Promise.race([call(), timeout, ...(terminal ? [terminal] : [])]);
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(timer);
  }
}

const knownTerminal = (outcome?: PasskeyOutcome): outcome is Terminal =>
  outcome === "completed" || outcome === "rejected";

const unavailable = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error &&
  (error.code === "UNIMPLEMENTED" || error.code === "UNAVAILABLE");

function submitOutcome(send: () => Promise<PasskeyResult>): Promise<PasskeyOutcome> {
  try {
    return send().then(
      (result) => result.outcome,
      (error: unknown) => {
        if (unavailable(error)) return "rejected";
        throw error;
      },
    );
  } catch {
    return Promise.resolve("rejected");
  }
}

export async function resolvePasskeyHandoff(
  bridge: Pick<KiyoPasskeyPlugin, "getRequestOutcome" | "cancelRequest">,
  id: string,
  deadline: number,
  send: () => Promise<PasskeyResult>,
  terminal: Promise<Terminal>,
): Promise<Terminal | "unknown"> {
  const check = (operation: () => Promise<{ outcome: PasskeyOutcome }>, delay = REPLY_MS) =>
    boundedBridge(async () => (await operation()).outcome, delay, terminal);
  const query = () => check(() => bridge.getRequestOutcome({ id }));

  let outcome = await boundedBridge(() => submitOutcome(send), REPLY_MS, terminal);
  if (knownTerminal(outcome)) return outcome;
  outcome = await query();
  if (knownTerminal(outcome)) return outcome;
  outcome = await check(() => bridge.cancelRequest({ id }));
  if (knownTerminal(outcome)) return outcome;
  outcome = await query();
  if (knownTerminal(outcome)) return outcome;
  if (outcome === "pending" && performance.now() < deadline) {
    const final = await boundedBridge(() => terminal, Math.min(120_000, deadline - performance.now()));
    if (knownTerminal(final)) return final;
    outcome = await query();
    if (knownTerminal(outcome)) return outcome;
  }
  return "unknown";
}
