import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export interface KiyoSupportEnvironment {
  androidVersion: string;
  model: string;
  webViewVersion: string;
}

export interface KiyoUncaughtRejection {
  kind: string;
  frame: string;
}

export interface KiyoSupportPlugin {
  addListener(
    eventName: "uncaughtRejection",
    listener: (event: KiyoUncaughtRejection) => void,
  ): Promise<PluginListenerHandle>;
  getEnvironment(): Promise<KiyoSupportEnvironment>;
  sendReport(options: { to: string; subject: string; body: string }): Promise<{ method: "mail" | "share" }>;
}

const KiyoSupport = registerPlugin<KiyoSupportPlugin>("KiyoSupport", {
  web: () => import("./kiyosupport.web").then((m) => new m.KiyoSupportWeb()),
});

export { KiyoSupport };
