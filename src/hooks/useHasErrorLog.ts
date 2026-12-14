import { useSyncExternalStore } from "react";
import { readErrorLog, subscribeErrorLog } from "@/errorLog";

const hasEntries = () => readErrorLog().length > 0;

export function useHasErrorLog(): boolean {
  return useSyncExternalStore(subscribeErrorLog, hasEntries);
}
