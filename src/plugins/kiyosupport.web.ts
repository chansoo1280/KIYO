import { WebPlugin } from "@capacitor/core";
import type { KiyoSupportEnvironment, KiyoSupportPlugin } from "@/plugins/kiyosupport";

export class KiyoSupportWeb extends WebPlugin implements KiyoSupportPlugin {
  async getEnvironment(): Promise<KiyoSupportEnvironment> {
    const ua = navigator.userAgent;
    const android = /Android ([\d.]+)/.exec(ua)?.[1] ?? "web";
    const chrome = /Chrome\/([\d.]+)/.exec(ua)?.[1] ?? "unknown";
    return { androidVersion: android, model: "web", webViewVersion: chrome };
  }

  async sendReport(options: { to: string; subject: string; body: string }): Promise<{ method: "mail" | "share" }> {
    const href = `mailto:${options.to}?subject=${encodeURIComponent(options.subject)}&body=${encodeURIComponent(options.body)}`;
    window.location.href = href;
    return { method: "mail" };
  }
}
