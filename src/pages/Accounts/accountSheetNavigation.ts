import type { Location } from "react-router-dom";

export interface AccountSheetRouteState {
  accountListBackground: Location;
  sheetToken: string;
}

const ACCOUNT_LIST_LOCATION: Location = { pathname: "/accounts", search: "", hash: "", state: null, key: "default" };

let lastNavigation: { token: string; vaultName: string | null } | null = null;

export function createAccountSheetState(vaultName: string | null, location: Location = ACCOUNT_LIST_LOCATION): AccountSheetRouteState {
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


export function isAccountSheetPath(pathname: string): boolean {
  return /^\/accounts\/\d+$/.test(pathname);
}
