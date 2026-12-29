let handler: (() => boolean) | null = null;
const dialogHandlers: (() => void)[] = [];

export function setBackButtonOverride(next: (() => boolean) | null): void {
  handler = next;
}

export function pushDialogBackHandler(close: () => void): () => void {
  const entry = () => close();
  dialogHandlers.push(entry);
  return () => {
    dialogHandlers.splice(dialogHandlers.indexOf(entry), 1);
  };
}

export function runBackButtonOverride(): boolean {
  if (handler?.()) return true;
  const closeTopDialog = dialogHandlers.at(-1);
  if (!closeTopDialog) return false;
  closeTopDialog();
  return true;
}
