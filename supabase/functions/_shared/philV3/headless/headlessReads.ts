/**
 * Phil headless run: deterministic read-tool scoping from the widget descriptor
 * (pure). Security hardening slice SEC-SWARM-01.
 *
 * A task widget declares what it reads in two places on its descriptor:
 *   1. `reads`: `table.column` paths (validated by `descriptorV1.ts` `READ_PATH`,
 *      e.g. `donations.amount`, `event_rsvps.status`) or direct read capability
 *      names.
 *   2. `actions`: in `starterCatalog.ts`, `actions` carries both governed write
 *      capabilities (`PHIL_ACTION_CAPABILITY_NAMES`, offered as `actionTools`)
 *      and client read-handler scope names (`STARTER_READ_ACTIONS`, e.g.
 *      `team-list` so a `member-task-assign` starter can look up the assignee's
 *      profile id, or `event-list` on `morning-briefing`).
 *
 * Before this module, `headlessLive.ts` filtered `actionTools` in code while
 * `reads` only rode the user prompt (`"Read only what this task declares: ..."`),
 * leaving the full seat read pool offered to the model. Here `allowedHeadlessReads`
 * resolves the closed set of `capabilityName`s the run may call, and
 * `headlessReadGuardFor` enforces the same set at the registry `invoke()`
 * backstop (`resolve.ts`, step 1b) after the installer's seat `recordAccess`.
 *
 * Fail closed: an empty `reads` and `allowedActions` resolves to an empty set,
 * offering zero read tools. A write or unknown capability name is never
 * admitted into the read set.
 *
 * Pure. No I/O. No `any`. No em dashes.
 */

import { CONNECTOR_READ_CAPABILITY_NAMES } from '../../world-model/registry/connectorReadCapabilities.ts';
import { P0_READ_CAPABILITY_NAMES } from '../agent/readTools.ts';

const DONOR_READ_CAPABILITIES: readonly string[] = [
  'list_recent_donations',
  'get_giving_summary',
  'list_unthanked_gifts',
  'list_top_donors',
  'list_lapsed_donors',
  'list_donor_call_list',
  ...CONNECTOR_READ_CAPABILITY_NAMES,
];

const TRANSACTION_READ_CAPABILITIES: readonly string[] = [
  'list_recent_transactions',
  'get_burn_summary',
  'get_program_cost_snapshot',
  'get_board_money_pack',
  'get_reporting_readiness',
  'get_integration_status',
];

const FUND_READ_CAPABILITIES: readonly string[] = ['list_funds', 'get_board_money_pack'];

const BUDGET_READ_CAPABILITIES: readonly string[] = ['list_budgets', 'get_board_money_pack'];

const GRANT_READ_CAPABILITIES: readonly string[] = [
  'list_open_grants',
  'list_awarded_grants',
  'list_grant_applications',
  'list_grant_allocations',
  'get_reporting_readiness',
];

const PROGRAM_READ_CAPABILITIES: readonly string[] = [
  'list_active_programs',
  'get_program_detail',
  'list_program_artifacts',
  'get_program_surface_activity',
  'list_program_campaigns',
];

const CAMPAIGN_READ_CAPABILITIES: readonly string[] = [
  'list_active_campaigns',
  'list_program_campaigns',
];

const EVENT_READ_CAPABILITIES: readonly string[] = ['list_recent_events'];

const TEAM_READ_CAPABILITIES: readonly string[] = ['list_team_members'];

const VOLUNTEER_READ_CAPABILITIES: readonly string[] = [
  'list_volunteers',
  'list_coordination_loops',
];

const ORG_AND_VERIFICATION_READ_CAPABILITIES: readonly string[] = [
  'get_map_presence',
  'list_nearby_orgs',
  'get_verification_status',
  'list_verification_attestations',
  'get_compliance_posture',
  'search_org_knowledge',
  'open_passage',
  'search_sector_knowledge',
  'search_public_web',
];

/**
 * Table name (the prefix before `.` in `descriptor.reads`) -> the read
 * capabilities that query that table.
 */
const READ_CAPABILITIES_BY_TABLE: Readonly<Record<string, readonly string[]>> = {
  donations: DONOR_READ_CAPABILITIES,
  crm_contacts: DONOR_READ_CAPABILITIES,
  donor_call_list: DONOR_READ_CAPABILITIES,
  donors: DONOR_READ_CAPABILITIES,
  financial_transactions: TRANSACTION_READ_CAPABILITIES,
  recurring_expenses: TRANSACTION_READ_CAPABILITIES,
  nonprofit_funds: FUND_READ_CAPABILITIES,
  budgets: BUDGET_READ_CAPABILITIES,
  budget_line_items: BUDGET_READ_CAPABILITIES,
  grant_allocations: ['list_grant_allocations'],
  nonprofit_grants: GRANT_READ_CAPABILITIES,
  nonprofit_grant_applications: GRANT_READ_CAPABILITIES,
  grant_opportunities: GRANT_READ_CAPABILITIES,
  nonprofit_programs: PROGRAM_READ_CAPABILITIES,
  program_artifacts: PROGRAM_READ_CAPABILITIES,
  program_surface_records: PROGRAM_READ_CAPABILITIES,
  campaigns: CAMPAIGN_READ_CAPABILITIES,
  nonprofit_events: EVENT_READ_CAPABILITIES,
  event_rsvps: EVENT_READ_CAPABILITIES,
  nonprofit_team: TEAM_READ_CAPABILITIES,
  profiles: TEAM_READ_CAPABILITIES,
  volunteer_people: VOLUNTEER_READ_CAPABILITIES,
  volunteer_enquiries: VOLUNTEER_READ_CAPABILITIES,
  coordination_loops: VOLUNTEER_READ_CAPABILITIES,
  coordination_loop_steps: VOLUNTEER_READ_CAPABILITIES,
  phil_work_items: ['list_open_work_items'],
  nonprofits: ORG_AND_VERIFICATION_READ_CAPABILITIES,
  nonprofit_trust_signals: ORG_AND_VERIFICATION_READ_CAPABILITIES,
  verification_attestations: ORG_AND_VERIFICATION_READ_CAPABILITIES,
  nonprofits_bmf_raw: ORG_AND_VERIFICATION_READ_CAPABILITIES,
  nonprofit_board: ORG_AND_VERIFICATION_READ_CAPABILITIES,
  phil_knowledge_chunks: ['search_org_knowledge', 'open_passage'],
};

/**
 * Client read-handler names carried in `descriptor.actions` (`STARTER_READ_ACTIONS`
 * in `tests/widget-starter-catalog.test.ts`) -> the read capabilities they scope.
 */
const READ_CAPABILITIES_BY_ACTION_SCOPE: Readonly<Record<string, readonly string[]>> = {
  'donor-list': DONOR_READ_CAPABILITIES,
  'donor-giving-trends': DONOR_READ_CAPABILITIES,
  'financial-transactions': TRANSACTION_READ_CAPABILITIES,
  'financial-funds': FUND_READ_CAPABILITIES,
  'financial-budget': BUDGET_READ_CAPABILITIES,
  'grant-list': GRANT_READ_CAPABILITIES,
  'grant-draft-proposal': [
    ...GRANT_READ_CAPABILITIES,
    'search_org_knowledge',
    'open_passage',
    'search_sector_knowledge',
  ],
  'program-list': PROGRAM_READ_CAPABILITIES,
  'campaign-list': CAMPAIGN_READ_CAPABILITIES,
  'campaign-progress': CAMPAIGN_READ_CAPABILITIES,
  'event-list': EVENT_READ_CAPABILITIES,
  'event-list-rsvps': EVENT_READ_CAPABILITIES,
  'team-list': TEAM_READ_CAPABILITIES,
  'team-chart': TEAM_READ_CAPABILITIES,
};

const KNOWN_READ_CAPABILITY_NAMES: ReadonlySet<string> = new Set([
  ...P0_READ_CAPABILITY_NAMES,
  'search_org_knowledge',
  'open_passage',
  'search_sector_knowledge',
  'search_public_web',
  'browse_public_page',
]);

function addAll(target: Set<string>, items: readonly string[] | undefined): void {
  if (!items) return;
  for (const item of items) target.add(item);
}

/**
 * Resolve the closed set of read capability names a headless run may invoke
 * from its descriptor's `reads` and `allowedActions`.
 */
export function allowedHeadlessReads(
  reads: readonly string[],
  allowedActions: readonly string[] = [],
): ReadonlySet<string> {
  const out = new Set<string>();

  for (const raw of reads) {
    const entry = raw.trim();
    if (entry.length === 0) continue;
    if (KNOWN_READ_CAPABILITY_NAMES.has(entry)) {
      out.add(entry);
      continue;
    }
    addAll(out, READ_CAPABILITIES_BY_ACTION_SCOPE[entry]);
    const dot = entry.indexOf('.');
    const table = (dot >= 0 ? entry.slice(0, dot) : entry).toLowerCase();
    addAll(out, READ_CAPABILITIES_BY_TABLE[table]);
  }

  for (const raw of allowedActions) {
    const action = raw.trim();
    if (action.length === 0) continue;
    addAll(out, READ_CAPABILITIES_BY_ACTION_SCOPE[action]);
  }

  return out;
}

/**
 * True when an offered read tool is within the widget's resolved read set.
 */
export function headlessReadAllowed(
  allowedReads: ReadonlySet<string>,
  tool: { capabilityName: string; tool?: { name: string } },
): boolean {
  if (allowedReads.has(tool.capabilityName)) return true;
  if (tool.tool && allowedReads.has(tool.tool.name)) return true;
  return false;
}

/**
 * Registry backstop (`CapabilityContext.recordGuard`) for one headless run.
 * Composed AFTER the installer's seat `recordGuardFor(recordAccess)`, so seat
 * denials always take precedence and out-of-scope widget reads are refused
 * before any database query executes.
 */
export function headlessReadGuardFor(
  allowedReads: ReadonlySet<string>,
): (cap: { name: string; domain?: string }) => string | null {
  return (cap) =>
    allowedReads.has(cap.name) ? null : `This task is not scoped to read ${cap.name}.`;
}
