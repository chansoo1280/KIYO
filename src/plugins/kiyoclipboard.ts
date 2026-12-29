import { registerPlugin } from "@capacitor/core";

export interface KiyoClipboardPlugin {
  copy(options: {
    text: string;
    sensitive?: boolean;
    clearAfterSeconds?: number;
  }): Promise<{ keyboardKeepsHistory: boolean }>;

  clear(): Promise<void>;
}

const KiyoClipboard = registerPlugin<KiyoClipboardPlugin>("KiyoClipboard", {
  web: () => import("./kiyoclipboard.web").then((m) => new m.KiyoClipboardWeb()),
});

export { KiyoClipboard };
