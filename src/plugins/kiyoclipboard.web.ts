import { WebPlugin } from "@capacitor/core";
import type { KiyoClipboardPlugin } from "@/plugins/kiyoclipboard";

/**
 * 웹(개발 프리뷰) 폴백. 민감 표시는 지원하지 않는다.
 * 브라우저는 클립보드를 읽어 비교할 수 없는 경우가 많아, 마지막으로 넣은 값을 기억했다가 지운다.
 */
export class KiyoClipboardWeb extends WebPlugin implements KiyoClipboardPlugin {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastText: string | null = null;

  async copy(options: {
    text: string;
    sensitive?: boolean;
    clearAfterSeconds?: number;
  }): Promise<void> {
    await navigator.clipboard.writeText(options.text);
    this.lastText = options.text;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const seconds = options.clearAfterSeconds ?? 0;
    if (seconds > 0) {
      this.timer = setTimeout(() => {
        void this.clear();
      }, seconds * 1000);
    }
  }

  async clear(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.lastText === null) return;
    this.lastText = null;
    try {
      await navigator.clipboard.writeText("");
    } catch {
      // 포커스가 없으면 브라우저가 거부할 수 있다.
    }
  }
}
