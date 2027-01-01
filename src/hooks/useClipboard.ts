import { useCallback, useEffect, useRef, useState } from "react";
import { KiyoClipboard } from "@/plugins/kiyoclipboard";
import { useClipboardNoticeStore } from "@/store/clipboardNoticeStore";

export const CLIPBOARD_CLEAR_SECONDS = 30;

export function useClipboard({ trackRemainingTime = true } = {}) {
  const [copied, setCopied] = useState(false);
  const [remainingTime, setRemainingTime] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const copy = useCallback(async (text: string, { secret = false } = {}): Promise<boolean> => {
    try {
      const result = await KiyoClipboard.copy({
        text,
        sensitive: true,
        clearAfterSeconds: CLIPBOARD_CLEAR_SECONDS,
      });
      setCopied(true);
      if (secret && result?.keyboardKeepsHistory) useClipboardNoticeStore.getState().show();
      if (timerRef.current) clearInterval(timerRef.current);
      if (!trackRemainingTime) {
        // The native clipboard still expires after the same duration. Consumers
        // that only show "copied" need a single update when the badge expires.
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          setCopied(false);
        }, CLIPBOARD_CLEAR_SECONDS * 1000);
        return true;
      }
      setRemainingTime(CLIPBOARD_CLEAR_SECONDS);
      timerRef.current = setInterval(() => {
        setRemainingTime((prev) => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            timerRef.current = null;
            setCopied(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return true;
    } catch {
      return false;
    }
  }, [trackRemainingTime]);

  return { copy, copied, remainingTime };
}
