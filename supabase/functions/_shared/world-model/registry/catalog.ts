/**
 * Capability catalog with real handlers.
 *
 * Workspace finance/grants/programs reads (including get_reporting_readiness),
 * donor RFM, public discovery, staff prospecting, Discovery Map writers, and
 * the client-handler bridge writers (event-create / team-invite /
 * member-task-assign / campaign-create). See REPORTING_READINESS_CAPABILITIES,
 * DONOR_READ_CAPABILITIES, READ_COVERAGE_CAPABILITIES, WRITE_CAPABILITIES for
 * split modules.
 *
 * The handlers of the six workspace reads below (list_open_grants, list_active_programs,
 * list_recent_transactions, get_burn_summary, get_program_cost_snapshot, list_recent_donations)
 * live in ./catalog/, one module per domain they read. This file keeps those capability entries,
 * with their routing descriptions, and assembles the catalog.
 *
 * Tool taxonomy: a capability belongs here IFF its handler reads or mutates
 * canonical nonprofit domain data with no dependency on a consuming surface's
 * UI or agent runtime. Phil-surface-specific tools stay in phil-v2/ or philV3.
 */

import type { Capability, CapabilityHandler, ParameterDef } from './types.ts';
import { DISCOVERY_CAPABILITIES } from './discoveryCapabilities.ts';
import {
  listMyDonationsHandler,
  listMyTaxReceiptsHandler,
  listSupportedOrgUpdatesHandler,
  prepareGivingLinkHandler,
} from './donorPortalCapabilities.ts';
import { listOpenGrantsHandler } from './catalog/grants.ts';
import { listActiveProgramsHandler } from './catalog/programs.ts';
import {
  listRecentTransactionsHandler,
  getBurnSummaryHandler,
  getProgramCostSnapshotHandler,
} from './catalog/finance.ts';
import { listRecentDonationsHandler } from './catalog/donations.ts';
import { DONOR_READ_CAPABILITIES } from './donorReadCapabilities.ts';
import { GIVING_SUMMARY_CAPABILITIES } from './givingSummaryCapabilities.ts';
import { MAP_PRESENCE_CAPABILITIES } from './mapPresenceCapabilities.ts';
import { DONOR_CALL_LIST_CAPABILITIES } from './donorCallListCapabilities.ts';
import { GRANT_APPLICATION_CAPABILITIES } from './grantApplicationCapabilities.ts';
import { GRANT_FUNDING_READ_CAPABILITIES } from './grantFundingCapabilities.ts';
import { FINANCE_LEDGER_READ_CAPABILITIES } from './financeLedgerReadCapabilities.ts';
import { COORDINATION_LOOP_READ_CAPABILITIES } from './coordinationLoopReadCapabilities.ts';
import { COMPLIANCE_READ_CAPABILITIES } from './complianceCapabilities.ts';
import { WORK_ITEM_CAPABILITIES } from './workItemCapabilities.ts';
import { MONITOR_READ_CAPABILITIES } from './monitorReadCapabilities.ts';
import { READ_COVERAGE_CAPABILITIES } from './readCoverageCapabilities.ts';
import { PROGRAM_WORKSPACE_CAPABILITIES } from './programWorkspaceCapabilities.ts';
import { VOLUNTEER_DISCOVERY_CAPABILITIES } from './volunteerDiscoveryCapabilities.ts';
import { ORG_CALENDAR_CAPABILITIES } from './orgCalendarCapabilities.ts';
import { TEAMMATE_ACTIVITY_CAPABILITIES } from './teammateActivityCapabilities.ts';
import { VERIFICATION_CAPABILITIES } from './verificationCapabilities.ts';
import { BOARD_AND_STEWARDSHIP_CAPABILITIES } from './boardAndStewardshipCapabilities.ts';
import { REPORTING_READINESS_CAPABILITIES } from './reportingReadinessCapabilities.ts';
import { INTEGRATION_STATUS_CAPABILITIES } from './integrationStatusCapabilities.ts';
import { READ_CONNECTED_SOURCE_CAPABILITY } from './readConnectedSourceCapability.ts';
import { CONNECTOR_READ_CAPABILITIES } from './connectorReadCapabilities.ts';
import { CONNECTOR_WRITE_CAPABILITIES } from './connectorWriteCapabilities.ts';
import { WRITE_CAPABILITIES } from './writeCapabilities.ts';
import { WORLD_LENS_CAPABILITIES } from './worldLens/mod.ts';
import { BACKBONE_CRM_READ_CAPABILITIES } from './backboneCrmCapabilities.ts';
import { BACKBONE_FOUNDATION_READ_CAPABILITIES } from './backboneFoundationCapabilities.ts';
import { BACKBONE_CSR_VETTING_READ_CAPABILITIES } from './backboneCsrVettingCapabilities.ts';

// ─── 1. list_open_grants (workspace) ────────────────────────────────────

const listOpenGrants: Capability = {
  name: 'list_open_grants',
  // LEGACY, AND ITS DESCRIPTION IS THE ROUTING SURFACE. This reads `nonprofit_grants`,
  // which has held zero rows on production since it was created: it answered "no open
  // grants" to every organization forever while the Grants board showed real work. The
  // verb stays registered because retiring a capability name breaks TOOL_SURFACE_MAP,
  // the manifest and the routing goldens.
  //
  // What could NOT stay is the old description, which read "Use when the user asks about
  // grants THIS nonprofit is actively working on ... or the grant pipeline". That is
  // precisely the description a model should pick for "write our grant application", and
  // picking it returns nothing, so the model concludes the org has no applications and
  // says so. Measured 2026-08-25: Haiku 4.5 took this verb on both
  // `write-application-bare` and `loi-named-funder`, answered "you have no open grant
  // applications" against a workspace holding four, and then asked a generic clarifying
  // question because it had no real record to name. Sonnet happened to pick the other
  // verb. A trap that only a smaller model falls into is still a trap.
  //
  // So the description now steers to `list_grant_applications` and says plainly that
  // this one is almost always empty. Deprecating in prose is what a registered-but-dead
  // verb can do without a breaking rename.
  description:
    'DEPRECATED and almost always EMPTY. Reads the legacy `nonprofit_grants` table, ' +
    'which holds no rows for essentially every organization. Use ' +
    '`list_grant_applications` instead for the grant pipeline, current applications, ' +
    'funders being pitched, and deadlines: that is the table the intake and the Grants ' +
    'board actually write. Call this one only if `list_grant_applications` has already ' +
    'returned nothing and you specifically need the legacy rows. An empty result here ' +
    'does NOT mean the organization has no grant work.',
  access: 'read',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum grants to return (1-10). Default 5.',
        minimum: 1,
        maximum: 10,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'List of open workspace grants.',
    fields: { count: { type: 'number' }, grants: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['grants'], requiresAuth: true },
  handler: listOpenGrantsHandler,
  tags: ['pipeline', 'deadlines'],
};

// ─── 2. list_active_programs (workspace) ────────────────────────────────

const listActivePrograms: Capability = {
  name: 'list_active_programs',
  description:
    "Use when the user asks about the nonprofit's programs and services, or searches for a " +
    'specific program by name, category, or location. Returns programs with id, name, status, ' +
    'summary, category, location, budget, and staffCount. Pass `query` to search across all ' +
    'statuses (including draft, planned, or paused programs), or `includeAllStatuses: true` to ' +
    'list every program on record.',
  access: 'read',
  scope: 'workspace',
  domain: 'programs',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum programs to return (1-25). Default 15.',
        minimum: 1,
        maximum: 25,
      },
      query: {
        type: 'string',
        description:
          'Optional case-insensitive substring search across program name, description, category, and location.',
      },
      includeAllStatuses: {
        type: 'boolean',
        description:
          'When true (or when query is provided), include draft, planned, paused, and completed programs alongside active ones.',
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'List of workspace programs with status, search match metadata, and totals.',
    fields: {
      count: { type: 'number' },
      matchedQuery: { type: ['string', 'null'] },
      programs: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: ['programs'], requiresAuth: true },
  handler: listActiveProgramsHandler,
  tags: ['programs', 'overview'],
};

// ─── 3. list_recent_transactions (workspace) ────────────────────────────

const listRecentTransactions: Capability = {
  name: 'list_recent_transactions',
  description:
    'Use when the user asks about recent money flow — last expenses, recent income, spending by category. ' +
    'Returns id, date, amount, transactionType, classifiedDirection, category, vendorName. ' +
    'Do NOT use for recurring bills (use get_burn_summary) or donation gifts only (use list_recent_donations).',
  access: 'read',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum transactions to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
      category: {
        type: 'string',
        description: 'Optional case-insensitive category filter.',
      },
      direction: {
        type: 'string',
        description: 'Optional "income" or "expense" filter.',
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Recent financial transactions.',
    fields: { count: { type: 'number' }, transactions: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['organization'], requiresAuth: true },
  handler: listRecentTransactionsHandler,
  tags: ['finance', 'transactions'],
};

// ─── 4. get_burn_summary (workspace) ────────────────────────────────────

const getBurnSummary: Capability = {
  name: 'get_burn_summary',
  description:
    'Use when the user asks about monthly burn, recurring overhead, or recent net flow. ' +
    'Returns recurringMonthlyTotal, recurringByCategory, last30d expense/income sums, and limitations. ' +
    'Does not prove cash runway or affordability because cash balance and restrictions are not included.',
  access: 'read',
  scope: 'workspace',
  domain: 'finance',
  input: { type: 'object', properties: {}, required: [] },
  output: {
    type: 'object',
    description: 'Burn signals and recent net flow with explicit limitations.',
    fields: {
      recurringMonthlyTotal: { type: 'number' },
      last30dNet: { type: 'number' },
    },
  },
  preconditions: { requiredEntities: ['organization'], requiresAuth: true },
  handler: getBurnSummaryHandler,
  tags: ['finance', 'burn', 'runway'],
};

// ─── 5. get_program_cost_snapshot (workspace) ───────────────────────────

const getProgramCostSnapshot: Capability = {
  name: 'get_program_cost_snapshot',
  description:
    'Use when the user asks about cost allocation across programs or overhead vs mission spend. ' +
    'Returns totalExpenseUsd, programDirectUsd, unallocatedUsd, byProgram breakdown. ' +
    'Do NOT use for cash-on-hand or runway months (those are not available from burn tools).',
  access: 'read',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      window_days: {
        type: 'integer',
        description: 'Trailing day window (7-180). Default 90.',
        minimum: 7,
        maximum: 180,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Program-level cost breakdown.',
    fields: {
      totalExpenseUsd: { type: 'number' },
      byProgram: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: ['programs'], requiresAuth: true },
  handler: getProgramCostSnapshotHandler,
  tags: ['finance', 'programs', 'costs'],
};

// ─── 6. list_recent_donations (workspace) ───────────────────────────────

const listRecentDonations: Capability = {
  name: 'list_recent_donations',
  description:
    'Use when the user asks about recent gifts, donor activity, or fundraising momentum. ' +
    'Returns a bounded sample of completed gifts, their recorded currencies, sampleTotals and queryScope. ' +
    'Sample totals are not whole-period totals, ledger income, or fund balances. Mixed or unknown currencies cannot be combined. ' +
    'Do NOT use for totals or "how much was given / raised" questions, by program or fund (use get_giving_summary), ' +
    'or for general expense flow (use list_recent_transactions).',
  access: 'read',
  scope: 'workspace',
  domain: 'donors',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum donations (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
      windowDays: {
        type: 'integer',
        description: 'Look-back window in days (1-365). Default 90.',
        minimum: 1,
        maximum: 365,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Recent donation records with sample totals, query scope, and coverage.',
    fields: {
      count: { type: 'number' },
      donations: { type: 'array' },
      sampleTotals: { type: 'object' },
      coverage: { type: 'object' },
      queryScope: { type: 'object' },
    },
  },
  preconditions: { requiredEntities: ['donations'], requiresAuth: true },
  handler: listRecentDonationsHandler,
  tags: ['donors', 'fundraising'],
};

// ─── Catalog export ─────────────────────────────────────────────────────

const donorCap = (
  name: string,
  description: string,
  properties: Record<string, ParameterDef>,
  handler: CapabilityHandler,
): Capability => ({
  name,
  description,
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: { type: 'object', properties, required: [] },
  output: { type: 'object', description },
  preconditions: { requiresAuth: true },
  handler,
});

const ORG_PARAM: ParameterDef = { type: 'string', description: 'Optional nonprofit id.' };
const YEAR_PARAM: ParameterDef = { type: 'integer', minimum: 2000, maximum: 2100 };
const LIMIT_50: ParameterDef = { type: 'integer', minimum: 1, maximum: 50 };

const prepareGivingLinkCap = donorCap(
  'prepare_giving_link',
  'Read live Every.org charity metadata and build a 1-click Every.org giving link (card, ACH, DAFpay, stocks, crypto) with Partner Webhook attribution and advisory donor designation.',
  {
    nonprofitId: ORG_PARAM,
    query: {
      type: 'string',
      description: 'Optional charity name, slug, or 9-digit EIN to search on Every.org.',
    },
    amountDollars: {
      type: 'number',
      description: 'Optional preset gift amount in USD (1 to 1000000).',
      minimum: 1,
      maximum: 1000000,
    },
    frequency: {
      type: 'string',
      description: 'Optional gift cadence: ONCE, MONTHLY, or YEARLY.',
      enum: ['ONCE', 'MONTHLY', 'YEARLY'],
    },
    programId: { type: 'string', description: 'Optional program id for workspace attribution.' },
    designation: {
      type: 'string',
      description:
        'Optional advisory donor designation note (Every.org grants are unrestricted cash grants).',
    },
  },
  prepareGivingLinkHandler,
);

export const CAPABILITY_CATALOG: readonly Capability[] = Object.freeze([
  listOpenGrants,
  listActivePrograms,
  listRecentTransactions,
  getBurnSummary,
  getProgramCostSnapshot,
  listRecentDonations,
  prepareGivingLinkCap,
  ...DISCOVERY_CAPABILITIES,
  ...GRANT_APPLICATION_CAPABILITIES,
  ...GRANT_FUNDING_READ_CAPABILITIES,
  // Readers before writers (2026-09-15): funds, budgets, grant allocations and
  // the coordination loop ledger, the four tables Phil could write toward or be
  // asked about and could not read.
  ...FINANCE_LEDGER_READ_CAPABILITIES,
  ...COORDINATION_LOOP_READ_CAPABILITIES,
  // CA-011 (2026-09-22): the compliance engine's verdicts, derived from the
  // organization's records by packages/compliance, never by the model.
  ...COMPLIANCE_READ_CAPABILITIES,
  ...WORK_ITEM_CAPABILITIES,
  ...MONITOR_READ_CAPABILITIES,
  ...DONOR_READ_CAPABILITIES,
  // T450: whole-period giving totals, computed on the server so the model never adds.
  ...GIVING_SUMMARY_CAPABILITIES,
  ...MAP_PRESENCE_CAPABILITIES,
  // WL-01 (2026-10-12): the World Lens. Public, keyed on ISO-3 and p-codes,
  // every number traced to a publisher's row or returned as a named gap.
  ...WORLD_LENS_CAPABILITIES,
  ...DONOR_CALL_LIST_CAPABILITIES,
  ...READ_COVERAGE_CAPABILITIES,
  ...PROGRAM_WORKSPACE_CAPABILITIES,
  ...VOLUNTEER_DISCOVERY_CAPABILITIES,
  // The org's own calendar: events, grant deadlines and task due dates (T18).
  ...ORG_CALENDAR_CAPABILITIES,
  // What one teammate did (T20, wired by T24). This static entry is not enabled
  // and reads nothing; a turn with `phil.teammate_activity` on binds its own
  // copy to the asker's client and offers that one instead.
  ...TEAMMATE_ACTIVITY_CAPABILITIES,
  ...VERIFICATION_CAPABILITIES,
  ...REPORTING_READINESS_CAPABILITIES,
  ...INTEGRATION_STATUS_CAPABILITIES,
  READ_CONNECTED_SOURCE_CAPABILITY,
  // One read per connector spec, generated (connectorReadCapabilities.ts).
  ...CONNECTOR_READ_CAPABILITIES,
  ...BOARD_AND_STEWARDSHIP_CAPABILITIES,
  ...BACKBONE_CRM_READ_CAPABILITIES,
  ...BACKBONE_FOUNDATION_READ_CAPABILITIES,
  ...BACKBONE_CSR_VETTING_READ_CAPABILITIES,
  ...WRITE_CAPABILITIES,
  // One staged write per declared connector write operation, generated
  // (connectorWriteCapabilities.ts). Executed only through connectorWriteDispatch.
  ...CONNECTOR_WRITE_CAPABILITIES,
]);

export const DONOR_PORTAL_CAPABILITIES: readonly Capability[] = Object.freeze([
  donorCap(
    'list_my_donations',
    'List authenticated donor gifts across Every.org, Zeffy, Chariot DAFpay, and Stripe.',
    { nonprofitId: ORG_PARAM, year: YEAR_PARAM, limit: LIMIT_50 },
    listMyDonationsHandler,
  ),
  donorCap(
    'list_my_tax_receipts',
    'Summarize authenticated donor tax-year receipts across 501(c)(3), quid-pro-quo, and DAF grants.',
    { taxYear: YEAR_PARAM, nonprofitId: ORG_PARAM, limit: LIMIT_50 },
    listMyTaxReceiptsHandler,
  ),
  donorCap(
    'list_supported_org_updates',
    'List published, non-confidential active program updates for supported or saved nonprofits.',
    { nonprofitId: ORG_PARAM, limit: { type: 'integer', minimum: 1, maximum: 25 } },
    listSupportedOrgUpdatesHandler,
  ),
  prepareGivingLinkCap,
]);

export const DONOR_PORTAL_EXTENDED_CATALOG: readonly Capability[] = Object.freeze([
  ...CAPABILITY_CATALOG,
  ...DONOR_PORTAL_CAPABILITIES.filter(
    (cap) => !CAPABILITY_CATALOG.some((existing) => existing.name === cap.name),
  ),
]);
