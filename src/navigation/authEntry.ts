export const AUTH_FROM_VAULT_LIST = "vault-list";

export function isAuthFromVaultList(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as { from?: unknown }).from === AUTH_FROM_VAULT_LIST
  );
}
