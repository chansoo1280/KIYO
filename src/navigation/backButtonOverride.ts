let handler: (() => boolean) | null = null;

export function setBackButtonOverride(next: (() => boolean) | null): void {
  handler = next;
}

export function runBackButtonOverride(): boolean {
  if (!handler) return false;
  return handler();
}
