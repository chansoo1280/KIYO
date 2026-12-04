import { registerPlugin } from "@capacitor/core";

export interface KiyoClipboardPlugin {
  /**
   * 값을 클립보드에 넣는다.
   * - sensitive(기본 true): Android 13+ 붙여넣기 미리보기에서 값을 가림
   * - clearAfterSeconds: 지정 시간 뒤 KIYO가 넣은 값이면 지움 (0 = 안 지움)
   */
  copy(options: {
    text: string;
    sensitive?: boolean;
    clearAfterSeconds?: number;
  }): Promise<void>;

  /** KIYO가 넣은 값이 남아 있으면 즉시 지운다. */
  clear(): Promise<void>;
}

const KiyoClipboard = registerPlugin<KiyoClipboardPlugin>("KiyoClipboard", {
  web: () => import("./kiyoclipboard.web").then((m) => new m.KiyoClipboardWeb()),
});

export { KiyoClipboard };
