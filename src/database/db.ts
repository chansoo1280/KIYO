import Dexie, { type Table } from "dexie";

export interface FileRecord {
  id: string;
  fileName: string;
  fileData: string;
  encrypted: boolean;
  salt?: string;
  createdAt: number;
  updatedAt: number;
  revision?: string;
}

export class KiyoDatabase extends Dexie {
  files!: Table<FileRecord, string>;

  constructor() {
    super("kiyo-db");
    this.version(15)
      .stores({
        files: "id, fileName, createdAt, updatedAt",
      })
      .upgrade(async (transaction) => {
        await transaction.table("accounts").clear();
        await transaction.table("templates").clear();
        await transaction.table("metadata").clear();
        await transaction.table("settings").clear();
      });
  }
}

export const db = new KiyoDatabase();

export const getDatabase = () => db;
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__KIYO_DEBUG__ = {
    ...((window as unknown as Record<string, unknown>).__KIYO_DEBUG__ ?? {}),
    __db: db,
  };
}
