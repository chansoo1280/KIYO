export const APPROVED_BASE: string;
export const APPROVAL_SOURCE: string;
export function approvalFor(base: string | undefined, state: string): { before: string; after: string } | undefined;
export function activeApprovalStates(base: string | undefined): string[];
export function sha256(bytes: Uint8Array): string;
export function matchesPair(pair: { before: string; after: string } | undefined, before: Uint8Array, after: Uint8Array): boolean;
export interface ApprovalRecord {
  state: string; before: string; after: string; source: string; actual: string; expected: string; diff: string;
}
export function acceptApprovedComparison(options: { results: string; base: string; state: string; actual: string; expected: string; diff: string }): ApprovalRecord & { base: string };
export function validateApprovalAudits(results: string, base: string): { records: ApprovalRecord[]; errors: string[] };
