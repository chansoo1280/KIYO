import { useCallback, useEffect, useRef, useState } from "react";
import { KiyoClipboard } from "@/plugins/kiyoclipboard";

/** 복사한 민감 값을 클립보드에서 지우기까지의 시간(초) */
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

  const copy = useCallback(async (text: string): Promise<boolean> => {
    try {
      // 실제 삭제는 플러그인이 맡는다(Android: 네이티브 타이머, 앱이 백그라운드여도 동작).
      await KiyoClipboard.copy({
        text,
        sensitive: true,
        clearAfterSeconds: CLIPBOARD_CLEAR_SECONDS,
      });
      setCopied(true);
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
