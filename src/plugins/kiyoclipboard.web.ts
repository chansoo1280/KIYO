import { WebPlugin } from "@capacitor/core";
import type { KiyoClipboardPlugin } from "@/plugins/kiyoclipboard";

// 결정: docs/decisions/0004-android-platform-workarounds.md
export class KiyoClipboardWeb extends WebPlugin implements KiyoClipboardPlugin {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastText: string | null = null;

  async copy(options: {
    text: string;
    sensitive?: boolean;
    clearAfterSeconds?: number;
  }): Promise<{ keyboardKeepsHistory: boolean }> {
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
    return { keyboardKeepsHistory: false };
  }

  async clear(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.lastText === null) return;
    this.lastText = null;
    try {
      await navigator.clipboard.writeText("");
    } catch {
    }
  }
}
