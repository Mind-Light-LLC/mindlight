/**
 * Finance surfaces (Edge / Deno runtime). Route id stays `financials`.
 *
 * Sub-tab ids mirror the CHILD ids in `financialsTabGroups.ts`; the four groups
 * (Overview, Money, Spending, Accounting) are a visual row, not addresses.
 *
 * Spending SoR pills (Inbox / Vendors / Overhead / Requests) stay nested inside
 * ExpenseTab. Wave H registers them as `financials:spending:<pill>` so Phil can
 * deep-link and talk about the full workplace (see phil-finance skill).
 *
 * `goals` and `integrations` are listed in `WORKSPACE_DEFERRED_SUB_TABS`, so
 * they carry `visible: false`: they exist in the config but are not on the
 * user's screen, and Phil must never point anyone at a surface that is not
 * there.
 *
 * Write levels carried over unchanged from `PHIL_FEATURE_ACCESS.financials`,
 * with Wave H additions: `transaction_match` and `payroll_allocate` as approve
 * writes (Phil stages; human confirms; never moves cash).
 *
 * Phil never moves money. No payment, payout, transfer, or Stripe and Plaid
 * rail action appears here at any level, and the registry tests assert it.
 */

import { surface, type PlatformSurface } from '../surfaceTypes.ts';
import { connectorSurfaceWrites } from '../../world-model/registry/connectorWriteCapabilities.ts';

/**
 * Every governed Spending write needs the Finance workspace, which the Standard
 * plan does not include (tier manifest `financials.accessible`). Refusals stay
 * level 'none' and carry no tier: they are refused on every plan.
 */
const withFinanceTier = (writes: PlatformSurface['writes']): PlatformSurface['writes'] =>
  writes.map((write) => (write.level === 'none' ? write : { ...write, requiredTier: 'plus' }));

const SPENDING_WRITES: PlatformSurface['writes'] = withFinanceTier([
  // Connector bills (create_bill in the books), generated, staged, never paid.
  ...connectorSurfaceWrites('financials:spending'),
  { action: 'sid-expense-intake', level: 'confirm', executor: 'assistant_action' },
  { action: 'sid-vendor-add', level: 'confirm', executor: 'assistant_action' },
  { action: 'sid-overhead-setup', level: 'confirm', executor: 'assistant_action' },
  { action: 'expense_categorize', level: 'confirm', executor: 'edge_action' },
  { action: 'transaction_match', level: 'confirm', executor: 'edge_action' },
  { action: 'payroll_allocate', level: 'confirm', executor: 'edge_action' },
  {
    action: 'delete_transaction',
    level: 'none',
    reason:
      'Deleting a recorded transaction is permanent, so it is not something Phil does. You can remove it yourself in Finance, Spending.',
  },
  {
    action: 'create_transaction',
    level: 'none',
    reason:
      'Recording a transaction by hand is not something Phil can do yet. You add one in Finance, Spending.',
  },
]);

export const FINANCE_SURFACES: readonly PlatformSurface[] = [
  surface('financials', {
    label: 'Finance',
    line: 'Finance workspace: recorded transactions and funding summaries backed by cited ledger entries.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
    gating: { freeLimited: true },
  }),

  surface('financials:overview', {
    label: 'Overview',
    line: 'The financial picture at a glance: balances, recent movement, and burn.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('financials:income', {
    label: 'Money In',
    line: 'Recorded income: donations, grants received, and deposits.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('financials:payouts', {
    label: 'Payouts',
    line: 'Money paid out through the connected giving rail.',
    visible: true,
    // Retired from the finance nav 2026-08-25 (R1); absorbed by
    // `financials:income`. Still readable, no longer a navigate target.
    navigable: false,
    read: 'full',
    writes: [],
  }),
  surface('financials:receipts', {
    label: 'Receipts & Donors',
    line: 'Tax receipts and the donor records behind recorded gifts.',
    visible: true,
    // Retired from the finance nav 2026-08-25 (R1); absorbed by
    // `financials:income`. Still readable, no longer a navigate target.
    navigable: false,
    read: 'full',
    writes: [],
  }),
  surface('financials:mappings', {
    label: 'Mappings',
    line: 'How Phil classifies accounts, funds, and programs, and where you correct it.',
    visible: true,
    // Retired from the finance nav 2026-08-25 (R1); absorbed by
    // `financials:income`. Still readable, no longer a navigate target.
    navigable: false,
    // Navigate-only until a TOOL_SURFACE_MAP verb backs this label.
    read: 'none',
    writes: [],
  }),
  surface('financials:spending', {
    label: 'Spending',
    line: 'Recorded expenses, vendors, invoices, and recurring costs.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: SPENDING_WRITES,
  }),

  // Nested Spending workplaces (ExpenseTab pills). Addressable for Phil navigate.
  // Writes stay on `financials:spending` (unique action ids across the registry).
  // read: none: Wave H skills (finance_coding_queue / payroll_split / …) carry the
  // live reads; these ids are deep-link targets, not TOOL_SURFACE_MAP labels yet.
  surface('financials:spending:inbox', {
    label: 'Inbox',
    line: 'Uncoded bank and books expenses waiting to match a vendor, overhead line, or payroll period.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [],
  }),
  surface('financials:spending:vendors', {
    label: 'Vendors',
    line: 'Vendor directory, invoices, and AP history. Pay still happens at the bank.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [],
  }),
  surface('financials:spending:overhead', {
    label: 'Overhead',
    line: 'Rent, utilities, insurance, and payroll schedules with allocation bases.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [],
  }),
  surface('financials:spending:requests', {
    label: 'Requests',
    line: 'Staff expense asks waiting for approve, then a matching payment in Inbox.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [],
  }),

  surface('financials:integrations', {
    label: 'Integrations',
    line: 'Accounting and banking connections that feed the ledger.',
    visible: false,
    navigable: false,
    read: 'scoped',
    writes: [],
  }),
  surface('financials:funds', {
    label: 'Funds',
    line: 'Restricted and unrestricted fund balances.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('financials:statements', {
    label: 'Statements',
    line: 'Financial position for a closed period, derived from your trial balance.',
    visible: true,
    // Retired from the finance nav 2026-08-25 (R1); absorbed by
    // `financials:tax`. Still readable, no longer a navigate target.
    navigable: false,
    // Navigate-only until a TOOL_SURFACE_MAP verb backs this label.
    read: 'none',
    writes: [],
  }),
  surface('financials:receivables', {
    label: 'Receivables',
    line: 'Pledges you are owed, and the schedule they come due on.',
    visible: true,
    // Retired from the finance nav 2026-08-25 (R1); absorbed by
    // `financials:tax`. Still readable, no longer a navigate target.
    navigable: false,
    // Navigate-only until a TOOL_SURFACE_MAP verb backs this label.
    read: 'none',
    writes: [],
  }),
  // Reporting primary (R1). Board Reports is its sibling child; Statements
  // rejoins as a segment in R5 once a trial balance can back it.
  surface('financials:tax', {
    label: 'Tax & 990',
    line: 'Functional expense classification and the figures behind the 990.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  // Labelled "Board Reports" until 2026-09-23; the segment pill now reads
  // Prepare, and the page heading "Prepare a report", because the donor and
  // IRS doors joined the board ones (T404). The id stays for every deep link.
  surface('financials:reports', {
    label: 'Prepare a report',
    line: 'Report Studio doors, grouped by audience: for the board (board package, budget vs actual, restricted funds, grant pipeline), for donors (donor relations report), for the IRS and auditors (tax summary). Each prepares a document from recorded figures for editing and export in the Studio.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('financials:goals', {
    label: 'Strategic Goals',
    line: 'Financial goals and targets.',
    visible: false,
    navigable: false,
    read: 'scoped',
    writes: [],
  }),
];
