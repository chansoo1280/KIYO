import { useCallback, useEffect, useRef, useState } from "react";
import { KiyoClipboard } from "@/plugins/kiyoclipboard";
import { useClipboardNoticeStore } from "@/store/clipboardNoticeStore";

export const CLIPBOARD_CLEAR_SECONDS = 30;

export function useClipboard() {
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
      setRemainingTime(CLIPBOARD_CLEAR_SECONDS);
      if (timerRef.current) clearInterval(timerRef.current);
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
  }, []);

  return { copy, copied, remainingTime };
}
