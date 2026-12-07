export type SaveHandler = () => Promise<void>;

let handler: SaveHandler | null = null;

export function registerSaveHandler(fn: SaveHandler): void {
  handler = fn;
}

export async function requestSave(): Promise<void> {
  await handler?.();
}
