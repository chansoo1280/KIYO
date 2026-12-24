type Job<T> = () => Promise<T>;

function fifo() {
  let tail: Promise<void> = Promise.resolve();
  return <T>(job: Job<T>): Promise<T> => {
    const result = tail.then(job);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };
}

const write = fifo();
export const enqueueBackup = fifo();
let lifecycle = 0;
let activeRequest = new AbortController();
export const vaultRequestSignal = (): AbortSignal => activeRequest.signal;

export function invalidatePasskeyRequests(): void {
  lifecycle++;
  activeRequest.abort();
  activeRequest = new AbortController();
}

export function vaultEpoch(): number {
  return lifecycle;
}

export interface VaultWrite {
  afterWrite(job: Job<void>): void;
}

export async function withVaultWrite<T>(
  job: (write: VaultWrite) => Promise<T>,
  waitForBackup = true,
): Promise<T> {
  const { result, backups } = await write(async () => {
    const pending: Job<void>[] = [];
    const result = await job({ afterWrite: (backup) => pending.push(backup) });
    const backups = pending.map((backup) => enqueueBackup(backup));
    return { result, backups };
  });
  if (waitForBackup) await Promise.all(backups);
  else for (const backup of backups) void backup.catch(() => {});
  return result;
}
