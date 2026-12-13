import type { Table } from "dexie";
import type { Account } from "@/models/account";

interface StoredFileRecord {
  fileName?: string;
  fileData: string;
}

interface KiyoDebug {
  getAccountStore?: () => { accountsCount: number; accounts: Account[] };
  __seedAccounts: (accounts: unknown[]) => void;
  __requestSave: () => Promise<void>;
  __setSession: (session: Record<string, unknown>) => void;
  __db?: { files?: Table<StoredFileRecord> };
}

interface ScrollMeasurement {
  frameTimings: { frameTime: number; fps: number }[];
  startTime: number;
  lastTime: number;
  scrollPos: number;
  maxScroll: number;
  SCROLL_DURATION: number;
  scrollFinished: boolean;
  frameCount: number;
}

declare global {
  interface Window {
    __KIYO_DEBUG__?: KiyoDebug;
    __scrollMeasurement?: ScrollMeasurement;
  }
}
