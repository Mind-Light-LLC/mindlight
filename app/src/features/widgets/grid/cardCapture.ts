/**
 * Universal "Add details" capture contract for every workspace card across all tabs.
 */
import type { CardDefinition, CardPage } from './gridTypes';
import type { ViewDatasetKind } from './viewNormalize';

export type CardCaptureKind = 'inline-form' | 'import-csv' | 'connect-source' | 'read-only-derived';

export interface CardCaptureAction {
  readonly label: string;
  readonly kind: CardCaptureKind;
  readonly derivedFromKeys?: readonly string[];
  readonly onTrigger?: () => void;
  readonly respectsApprovalPolicy?: boolean;
}

export interface CardPopupFilter {
  readonly period?: string;
  readonly category?: string;
  /** The one item a face's row stands for, by its id: the pop-up opens at it. */
  readonly item?: string;
}

const PAGE_LABELS: Record<CardPage, string> = {
  home: 'Add details',
  finances: 'Add financial detail',
  donors: 'Add donor detail',
  grants: 'Add grant detail',
  programs: 'Add program detail',
  events: 'Add event detail',
  campaigns: 'Add campaign detail',
  cases: 'Add case detail',
  team: 'Add team detail',
  'team-chat': 'Post update',
  verification: 'Add verification detail',
  auditing: 'Add audit evidence',
};

const APPROVAL_PAGES = new Set<CardPage>(['finances', 'grants', 'auditing']);

const DATASET_LABELS: Record<ViewDatasetKind, string> = {
  grants_portfolio: 'Add grant',
  grant_obligations: 'Add obligation',
  donations_ledger: 'Record gift',
  donor_stewardship: 'Log stewardship note',
  programs_enrollment: 'Add enrollment',
  pantry_inventory: 'Update inventory',
  finance_cash_flow: 'Record transaction',
  payroll_and_accounts: 'Add account or payroll detail',
  cases_caseload: 'Add case record',
  eligibility_verifications: 'Add verification record',
  proof_locked_disbursements: 'Draft disbursement',
  audit_trail_receipts: 'Add audit receipt',
  event_rsvps: 'Add RSVP',
};

const APPROVAL_DATASETS = new Set<ViewDatasetKind>([
  'grants_portfolio',
  'grant_obligations',
  'donations_ledger',
  'finance_cash_flow',
  'payroll_and_accounts',
  'proof_locked_disbursements',
  'audit_trail_receipts',
]);

export function resolveCardCapture(
  card: Pick<CardDefinition, 'page'>,
  explicit?: CardCaptureAction,
): CardCaptureAction {
  if (explicit) return explicit;
  return {
    label: PAGE_LABELS[card.page] ?? 'Add details',
    kind: 'inline-form',
    respectsApprovalPolicy: APPROVAL_PAGES.has(card.page),
  };
}

export function datasetCaptureAction(dataset: ViewDatasetKind): CardCaptureAction {
  return {
    label: DATASET_LABELS[dataset],
    kind: 'inline-form',
    respectsApprovalPolicy: APPROVAL_DATASETS.has(dataset),
  };
}
