/**
 * Widget Value Contract (Data In -> Metric of Success -> Value Out) and
 * dataset-to-mark compatibility matrix. Guarantees that every workspace card
 * and every Phil-composed widget is bound to live data with an ingestion path,
 * measures a concrete nonprofit success metric, and delivers an actionable output.
 */
import type { CardPage } from './gridTypes';
import {
  VIEW_DATASET_KINDS,
  type ViewDatasetKind,
  type ViewMarkKind,
  type ViewRenderDescriptor,
} from './viewNormalize';

export type WidgetIngestionPath = 'connector' | 'csv' | 'manual';
export type WidgetHealthState = 'healthy' | 'watch' | 'action_needed';
export type WidgetDeliverableKind = 'action' | 'export' | 'board_packet' | 'phil_citation';

export interface WidgetValueContract {
  readonly dataBinding: {
    readonly datasets: readonly ViewDatasetKind[];
    readonly ingestionPaths: readonly WidgetIngestionPath[];
    readonly freshnessField: string;
  };
  readonly outcomeMetric: {
    /** Plain-language operational question this widget answers. */
    readonly question: string;
    /** What the headline number measures. */
    readonly formula: string;
    /** Default nonprofit benchmark (org-editable via workspace settings). */
    readonly benchmark: {
      readonly label: string;
      readonly editableByOrg: boolean;
    };
    readonly healthStates: readonly WidgetHealthState[];
  };
  readonly deliverable: {
    readonly kind: WidgetDeliverableKind;
    readonly label: string;
    /** Job ID mapped in config/product-contract.yaml. */
    readonly jobId: string;
  };
}

/**
 * Explicit compatibility matrix between datasets and visual marks.
 * Prevents nonsensical pairings (such as a cash-runway battery on donor notes).
 */
export const DATASET_ALLOWED_MARKS: Record<ViewDatasetKind, readonly ViewMarkKind[]> = {
  grants_portfolio: ['gantt', 'funnel', 'bars', 'rings', 'meters', 'table'],
  grant_obligations: ['gantt', 'meters', 'bars', 'rings', 'table'],
  donations_ledger: ['bars', 'area', 'rings', 'sankey', 'meters', 'table'],
  donor_stewardship: ['funnel', 'bars', 'rings', 'meters', 'table'],
  programs_enrollment: ['bars', 'meters', 'funnel', 'rings', 'gantt', 'table'],
  pantry_inventory: ['meters', 'bars', 'rings', 'table'],
  finance_cash_flow: ['bars', 'area', 'sankey', 'battery', 'rings', 'meters', 'table'],
  payroll_and_accounts: ['battery', 'bars', 'meters', 'rings', 'table'],
  cases_caseload: ['funnel', 'meters', 'bars', 'gantt', 'table'],
  eligibility_verifications: ['funnel', 'meters', 'bars', 'rings', 'table'],
  proof_locked_disbursements: ['bars', 'meters', 'sankey', 'rings', 'table'],
  audit_trail_receipts: ['bars', 'area', 'meters', 'table'],
  event_rsvps: ['rings', 'meters', 'bars', 'table'],
};

export const DATASET_VALUE_CONTRACTS: Record<ViewDatasetKind, WidgetValueContract> = {
  grants_portfolio: {
    dataBinding: {
      datasets: ['grants_portfolio'],
      ingestionPaths: ['manual', 'csv'],
      freshnessField: 'updated_at',
    },
    outcomeMetric: {
      question: 'Are we winning enough grant funding to cover program commitments?',
      formula: 'Active awarded and pending grant dollars by stage',
      benchmark: { label: '>= 35% submission-to-award rate', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Advance or submit pending grant application',
      jobId: 'GR-11',
    },
  },
  grant_obligations: {
    dataBinding: {
      datasets: ['grant_obligations'],
      ingestionPaths: ['manual', 'csv'],
      freshnessField: 'due_at',
    },
    outcomeMetric: {
      question: 'Are all funder reports and spend-down deadlines on schedule?',
      formula: 'On-time vs. upcoming and overdue grant obligations',
      benchmark: { label: '100% funder obligations filed on time', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'phil_citation',
      label: 'Draft funder report with cited obligation deadlines',
      jobId: 'GR-14',
    },
  },
  donations_ledger: {
    dataBinding: {
      datasets: ['donations_ledger'],
      ingestionPaths: ['connector', 'csv', 'manual'],
      freshnessField: 'received_date',
    },
    outcomeMetric: {
      question: 'How diversified and steady is incoming donor revenue?',
      formula: 'Completed gifts grouped by channel and period',
      benchmark: { label: 'No single channel > 60% of giving', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'export',
      label: 'Export gift ledger and tax-ready donor receipts',
      jobId: 'DN-02',
    },
  },
  donor_stewardship: {
    dataBinding: {
      datasets: ['donor_stewardship'],
      ingestionPaths: ['connector', 'csv', 'manual'],
      freshnessField: 'last_contacted_at',
    },
    outcomeMetric: {
      question: 'Are we thanking and retaining donors before they lapse?',
      formula: 'Donor retention rate and unthanked gift queue',
      benchmark: { label: '100% gifts thanked within 48 hours', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Send approved donor thank-you notes',
      jobId: 'DN-02',
    },
  },
  programs_enrollment: {
    dataBinding: {
      datasets: ['programs_enrollment'],
      ingestionPaths: ['manual', 'csv'],
      freshnessField: 'updated_at',
    },
    outcomeMetric: {
      question: 'Are programs reaching target community capacity?',
      formula: 'Active enrolled participants divided by funded capacity',
      benchmark: { label: '>= 85% program capacity utilized', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'board_packet',
      label: 'Include program reach summary in board and funder reports',
      jobId: 'PG-05',
    },
  },
  pantry_inventory: {
    dataBinding: {
      datasets: ['pantry_inventory'],
      ingestionPaths: ['manual', 'csv'],
      freshnessField: 'counted_at',
    },
    outcomeMetric: {
      question: 'Do we have enough essential supplies for upcoming distributions?',
      formula: 'Current stock ratio against target par level',
      benchmark: { label: '>= 70% stock across core items', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Flag low-stock items for replenishment',
      jobId: 'PG-05',
    },
  },
  finance_cash_flow: {
    dataBinding: {
      datasets: ['finance_cash_flow'],
      ingestionPaths: ['connector', 'csv', 'manual'],
      freshnessField: 'posted_at',
    },
    outcomeMetric: {
      question: 'How many months can the organization operate on unrestricted cash?',
      formula: 'Unrestricted liquid cash divided by 6-month average monthly burn',
      benchmark: { label: '>= 6 months operating reserve', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'board_packet',
      label: 'Export cash runway and budget-vs-actual board packet',
      jobId: 'BD-02',
    },
  },
  payroll_and_accounts: {
    dataBinding: {
      datasets: ['payroll_and_accounts'],
      ingestionPaths: ['connector', 'manual'],
      freshnessField: 'synced_at',
    },
    outcomeMetric: {
      question: 'Are unrestricted and restricted balances reconciled and safe for payroll?',
      formula: 'Liquid cash by restriction class versus upcoming payroll obligations',
      benchmark: { label: '100% accounts reconciled within 30 days', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Reconcile accounts and verify restricted fund coverage',
      jobId: 'MN-06',
    },
  },
  cases_caseload: {
    dataBinding: {
      datasets: ['cases_caseload'],
      ingestionPaths: ['manual'],
      freshnessField: 'updated_at',
    },
    outcomeMetric: {
      question: 'Are active client cases moving through intake and follow-up on time?',
      formula: 'Active cases by stage and overdue follow-up count',
      benchmark: { label: '0 overdue safety or follow-up check-ins', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Complete overdue case follow-ups',
      jobId: 'PG-05',
    },
  },
  eligibility_verifications: {
    dataBinding: {
      datasets: ['eligibility_verifications'],
      ingestionPaths: ['manual', 'csv'],
      freshnessField: 'verified_at',
    },
    outcomeMetric: {
      question: 'How quickly are household eligibility checks verified?',
      formula: 'Verified vs. pending eligibility determinations',
      benchmark: { label: '>= 90% verified within 5 business days', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Review pending eligibility evidence',
      jobId: 'PG-05',
    },
  },
  proof_locked_disbursements: {
    dataBinding: {
      datasets: ['proof_locked_disbursements'],
      ingestionPaths: ['manual', 'connector'],
      freshnessField: 'approved_at',
    },
    outcomeMetric: {
      question: 'Are disbursements backed by dual approval and valid proof?',
      formula: 'Proof-verified vs. pending approval disbursements',
      benchmark: { label: '100% disbursements approved with receipt proof', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Approve or attach missing proof to queued disbursements',
      jobId: 'MN-07',
    },
  },
  audit_trail_receipts: {
    dataBinding: {
      datasets: ['audit_trail_receipts'],
      ingestionPaths: ['connector', 'manual'],
      freshnessField: 'recorded_at',
    },
    outcomeMetric: {
      question: 'Is every consequential action backed by a durable audit receipt?',
      formula: 'Verified audit receipts by period and action class',
      benchmark: { label: '100% governed writes carry a durable receipt', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'export',
      label: 'Export audit-ready compliance ledger',
      jobId: 'BD-01',
    },
  },
  event_rsvps: {
    dataBinding: {
      datasets: ['event_rsvps'],
      ingestionPaths: ['manual', 'csv'],
      freshnessField: 'created_at',
    },
    outcomeMetric: {
      question: 'Will this event fill before RSVPs close?',
      formula: 'Seat-holding RSVPs against event capacity, with new RSVPs this week',
      benchmark: { label: 'On pace to fill capacity by the close date', editableByOrg: true },
      healthStates: ['healthy', 'watch', 'action_needed'],
    },
    deliverable: {
      kind: 'action',
      label: 'Draft an approved invite reminder to fill the remaining seats',
      jobId: 'DN-12',
    },
  },
};

const PAGE_PRIMARY_DATASET: Record<CardPage, ViewDatasetKind> = {
  home: 'finance_cash_flow',
  finances: 'finance_cash_flow',
  donors: 'donations_ledger',
  grants: 'grants_portfolio',
  programs: 'programs_enrollment',
  events: 'donations_ledger',
  campaigns: 'donations_ledger',
  cases: 'cases_caseload',
  team: 'audit_trail_receipts',
  'team-chat': 'audit_trail_receipts',
  verification: 'eligibility_verifications',
  auditing: 'audit_trail_receipts',
};

export function allowedMarksForDataset(dataset: ViewDatasetKind): readonly ViewMarkKind[] {
  return DATASET_ALLOWED_MARKS[dataset];
}

export function isMarkCompatibleWithDataset(dataset: ViewDatasetKind, mark: ViewMarkKind): boolean {
  return DATASET_ALLOWED_MARKS[dataset].includes(mark);
}

export function datasetValueContract(dataset: ViewDatasetKind): WidgetValueContract {
  return DATASET_VALUE_CONTRACTS[dataset];
}

export function resolveWidgetValueContract(
  page: CardPage,
  explicit?: WidgetValueContract,
): WidgetValueContract {
  return explicit ?? DATASET_VALUE_CONTRACTS[PAGE_PRIMARY_DATASET[page]];
}

export type ValueValidationResult =
  | { readonly ok: true; readonly contract: WidgetValueContract }
  | { readonly ok: false; readonly reason: string };

/**
 * Validates that a custom view descriptor has a real bound dataset, a compatible
 * visual mark, and a complete nonprofit value contract before persistence.
 */
export function validateViewDescriptorValue(
  descriptor: ViewRenderDescriptor,
): ValueValidationResult {
  if (!descriptor.title || !descriptor.title.trim()) {
    return { ok: false, reason: 'Widget title is required.' };
  }
  if (!(VIEW_DATASET_KINDS as readonly string[]).includes(descriptor.dataset)) {
    return { ok: false, reason: `Unknown dataset "${String(descriptor.dataset)}".` };
  }
  if (!isMarkCompatibleWithDataset(descriptor.dataset, descriptor.mark)) {
    const allowed = allowedMarksForDataset(descriptor.dataset).join(', ');
    return {
      ok: false,
      reason: `Mark "${descriptor.mark}" is not compatible with dataset "${descriptor.dataset}" (allowed: ${allowed}).`,
    };
  }
  const contract = datasetValueContract(descriptor.dataset);
  if (
    contract.dataBinding.ingestionPaths.length === 0 ||
    !contract.outcomeMetric.question.trim() ||
    !contract.outcomeMetric.formula.trim() ||
    !contract.deliverable.jobId.trim()
  ) {
    return { ok: false, reason: `Incomplete value contract for "${descriptor.dataset}".` };
  }
  return { ok: true, contract };
}
