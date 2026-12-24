export type ErrorOperation =
  | "render"
  | "global"
  | "unhandled-rejection"
  | "vault-save"
  | "vault-unlock"
  | "vault-create"
  | "vault-close"
  | "vault-delete"
  | "vault-import"
  | "account-save"
  | "account-delete"
  | "template-save"
  | "template-delete"
  | "form-submit"
  | "auto-backup"
  | "autofill-sync"
  | "passkey"
  | "autofill-save"
  | "autofill-settings"
  | "biometric"
  | "error-report";

export interface ErrorLogEntry {
  kind: string;
  operation: ErrorOperation;
  route: string;
  frames: string[];
  appVersion: string;
  firstAt: number;
  lastAt: number;
  count: number;
}

export interface ErrorReportEnvironment {
  appVersion: string;
  androidVersion: string;
  model: string;
  webViewVersion: string;
}
