import { registerPlugin } from "@capacitor/core";

export interface KiyoSupportEnvironment {
  androidVersion: string;
  model: string;
  webViewVersion: string;
}

export interface KiyoSupportPlugin {
  getEnvironment(): Promise<KiyoSupportEnvironment>;
  sendReport(options: { to: string; subject: string; body: string }): Promise<{ method: "mail" | "share" }>;
}

const KiyoSupport = registerPlugin<KiyoSupportPlugin>("KiyoSupport", {
  web: () => import("./kiyosupport.web").then((m) => new m.KiyoSupportWeb()),
});

export { KiyoSupport };
