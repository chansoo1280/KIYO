import { registerPlugin } from "@capacitor/core";

export interface KiyoBackupSecretPlugin {
  set(options: { name: string; value: string }): Promise<void>;
  get(options: { name: string }): Promise<{ value: string | null }>;
  remove(options: { name: string }): Promise<void>;
  removeByPrefix(options: { prefix: string }): Promise<void>;
}

const KiyoBackupSecret = registerPlugin<KiyoBackupSecretPlugin>("KiyoBackupSecret", {
  web: () => import("./kiyobackupsecret.web").then((m) => new m.KiyoBackupSecretWeb()),
});

export { KiyoBackupSecret };
