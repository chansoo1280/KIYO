import type { Location } from "react-router-dom";

export interface AccountSheetRouteState {
  accountListBackground: Location;
  sheetToken: string;
}

let lastNavigation: { token: string; vaultName: string | null } | null = null;

export function createAccountSheetState(location: Location, vaultName: string | null): AccountSheetRouteState {
  const token = crypto.randomUUID();
  lastNavigation = { token, vaultName };
  return { accountListBackground: location, sheetToken: token };
}

export function isCurrentSheetToken(token: string | undefined): boolean {
  return Boolean(lastNavigation && lastNavigation.token === token);
}

export function isCurrentSheetVault(vaultName: string | null): boolean {
  return Boolean(lastNavigation && lastNavigation.vaultName === vaultName);
}
