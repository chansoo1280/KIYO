import { WebPlugin } from "@capacitor/core";
import type { KiyoBackupSecretPlugin } from "@/plugins/kiyobackupsecret";

/**
 * 웹(개발 프리뷰/테스트) 폴백: 메모리에만 보관한다. 웹에서는 자동백업을 지원하지 않는다.
 */
export class KiyoBackupSecretWeb extends WebPlugin implements KiyoBackupSecretPlugin {
  private store = new Map<string, string>();

  async set({ name, value }: { name: string; value: string }): Promise<void> {
    this.store.set(name, value);
  }

  async get({ name }: { name: string }): Promise<{ value: string | null }> {
    return { value: this.store.get(name) ?? null };
  }

  async remove({ name }: { name: string }): Promise<void> {
    this.store.delete(name);
  }

  async removeByPrefix({ prefix }: { prefix: string }): Promise<void> {
    for (const key of [...this.store.keys()]) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }
}
