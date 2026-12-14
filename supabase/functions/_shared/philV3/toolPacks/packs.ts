/**
 * Phil's tool registry, grouped into domain packs (pure). Phil v4 always-on
 * program, Phases 3 and 6 (plan approved by Dishant 2026-10-13).
 *
 * Every pack lists EXISTING tools by the name they already carry (the world
 * model catalog, the specialist specs, the agent tool modules). Nothing here
 * defines a tool; it only says which job a tool serves. That grouping is a
 * nonprofit fact: grants work, finances work and program work are how an
 * organization divides its week, whatever model reads the list.
 *
 * Membership is data, in this one file. A new tool joins a pack by adding its
 * name to the pack's `tools` list, or, for a staged tool declared after cell
 * F3, through its declaration (`pack`, else its first pillar's default pack). Connector tools are matched by the naming
 * rule their generators already use (`list_<slug>_records`,
 * `<operation>_in_<slug>`), so a new connector spec needs no edit here.
 *
 * A tool in no pack is never offered (fail closed), and `buildTurnTools`
 * reports it as `unassigned` so the wiring can log it rather than lose it.
 *
 * No I/O, no `any`, no em dashes.
 */

import { derivedPackTools } from '../../lam/tools/derived/lists.ts';

export type PackName = 'core' | 'grants' | 'finances' | 'programs' | 'connectors';

/** The packs a turn can load on demand. `core` is always present. */
export type LoadablePack = Exclude<PackName, 'core'>;

export const PACK_NAMES: readonly PackName[] = [
  'core',
  'grants',
  'finances',
  'programs',
  'connectors',
];

export const LOADABLE_PACKS: readonly LoadablePack[] = [
  'grants',
  'finances',
  'programs',
  'connectors',
];

export interface ToolPack {
  name: PackName;
  /** One line, shown to the model for a pack it has not loaded. */
  description: string;
  /** Exact tool names. */
  tools: readonly string[];
  /** Name rules for generated tools (connectors). */
  patterns?: readonly RegExp[];
}

export const LOAD_TOOLS_TOOL_NAME = 'load_tools' as const;

const CORE: ToolPack = {
  name: 'core',
  description:
    'Universal turn tools: reaching the person, finding org/sector/web knowledge, navigation, and cross-workspace roster/activity.',
  tools: [
    'send_to_user',
    LOAD_TOOLS_TOOL_NAME,
    'navigate_user',
    'open_record',
    'search_org_knowledge',
    'open_passage',
    'recall_memory',
    'search_sector_knowledge',
    'search_public_web',
    'list_open_work_items',
    'list_team_members',
    'who_can_do',
    'get_activity_digest',
    'connect_integration',
    'emit_workspace_card',
  ],
};

const GRANTS: ToolPack = {
  name: 'grants',
  description:
    'Grant pipeline, applications, awards and allocations, LOIs, live funder search, compliance and verification.',
  tools: [
    'list_open_grants',
    'list_awarded_grants',
    'list_grant_applications',
    'list_grant_allocations',
    'record_awarded_grant',
    'propose_grant_allocation',
    'grant-create',
    'grant-save-to-workspace',
    'grant_approval',
    'grant_approve',
    'grant_draft',
    'grant_outcome',
    'grant_submit',
    'draft_grant_application',
    'review_grant_application',
    'search_tracked_opportunities',
    'find_grants_live',
    'match_initial_grants',
    'draft_loi',
    'create-application-folder',
    'generate-loi-docx',
    'get_verification_status',
    'list_verification_attestations',
    'get_compliance_posture',
    'delegate_to_grants',
    'delegate_to_compliance',
    'delegate_to_verification',
  ],
};

const FINANCES: ToolPack = {
  name: 'finances',
  description:
    'Books, funds, budgets, Form 990 discovery, expense coding and payroll, board money pack, plus donors and giving.',
  tools: [
    // The books.
    'list_recent_transactions',
    'get_burn_summary',
    'get_board_money_pack',
    'get_reporting_readiness',
    'get_program_cost_snapshot',
    'list_funds',
    'list_budgets',
    'get_finance_health',
    'get_functional_expense_split',
    'get_grant_spend',
    'list_uncoded_transactions',
    'discover_org_financials',
    'stage_expense_category',
    'expense_categorize',
    'payroll_allocate',
    'transaction_match',
    'sid-expense-intake',
    'sid-overhead-setup',
    'sid-vendor-add',
    // Money in: donors and giving. Donors have no pack of their own because
    // the plan names five packs; giving is read and reported with the books.
    'list_top_donors',
    'list_lapsed_donors',
    'list_unthanked_gifts',
    'list_recent_donations',
    'get_giving_summary',
    'list_donor_call_list',
    'prepare_giving_link',
    'donor-add',
    'build_donor_brief',
    'draft_stewardship_message',
    'draft_appeal',
    'delegate_to_auditor',
    'delegate_to_board',
    'delegate_to_development',
    'delegate_to_disbursements',
  ],
};

const PROGRAMS: ToolPack = {
  name: 'programs',
  description:
    'Programs and custom workspaces/widgets, mission ledger, team invites/tasks, campaigns, events, volunteers, the Giving Map and World Lens.',
  tools: [
    'list_active_programs',
    'get_program_detail',
    'list_program_artifacts',
    'get_program_surface_activity',
    'list_program_campaigns',
    'list_active_campaigns',
    'list_recent_events',
    'check_org_calendar',
    'list_volunteers',
    'discover_volunteer_opportunities',
    'list_coordination_loops',
    'get_teammate_activity',
    'draft_volunteer_confirmation',
    'discover_org_programs',
    'search_nonprofit_atlas',
    'setup_tailored_workspaces',
    'submit_plan',
    'program-create',
    'program-artifact-approve',
    'program-artifact-publish',
    'set_program_public_visibility',
    'campaign-create',
    'set_campaign_map_visibility',
    'event-create',
    'volunteer-opportunity-create',
    'mission_edit',
    'mission_seed',
    'stage_mission_seed',
    'stage_mission_edit',
    'team-invite',
    'member-task-assign',
    'set_public_context_enabled',
    'stage_workspace_create',
    'stage_widget_create',
    'stage_ui_surface_create',
    'stage_data_port_create',
    'get_map_presence',
    'list_nearby_orgs',
    'world_indicator',
    'world_rank',
    'world_places_where',
    'world_who_works_here',
    'map_focus',
    'delegate_to_programs',
    'delegate_to_cases',
  ],
};

const CONNECTORS: ToolPack = {
  name: 'connectors',
  description:
    'Connected tools (CRM, books, payments), web page browsing, computer sandbox calculations/CSV cleaning, standing monitors, skills, and background tasks.',
  tools: [
    'get_integration_status',
    'read_connected_source',
    'browse_public_page',
    'run_computer_sandbox',
    'skill_builder',
    'list_active_monitors',
    'stage_monitor_commit',
    'retire_monitor_commit',
    'propose_background_task',
  ],
  // connectorReadCapabilityName and connectorWriteCapabilityName in
  // world-model/registry, matched by shape so this module imports neither.
  patterns: [/^list_[a-z0-9_]+_records$/, /^[a-z0-9_]+_in_[a-z0-9_]+$/],
};

/** A pack plus the declared tools that join it, after its hand-listed ones. */
function withDeclaredTools(pack: ToolPack): ToolPack {
  const added = derivedPackTools(pack.name).filter((name) => !pack.tools.includes(name));
  return added.length > 0 ? { ...pack, tools: [...pack.tools, ...added] } : pack;
}

export const TOOL_PACKS: Readonly<Record<PackName, ToolPack>> = {
  core: withDeclaredTools(CORE),
  grants: withDeclaredTools(GRANTS),
  finances: withDeclaredTools(FINANCES),
  programs: withDeclaredTools(PROGRAMS),
  connectors: withDeclaredTools(CONNECTORS),
};

export function isLoadablePack(value: unknown): value is LoadablePack {
  return typeof value === 'string' && (LOADABLE_PACKS as readonly string[]).includes(value);
}

/**
 * The pack a tool belongs to, or null when it is in none. Exact names win over
 * patterns, so a hand-listed tool can never be captured by a connector rule.
 */
export function packForTool(name: string): PackName | null {
  for (const pack of PACK_NAMES) {
    if (TOOL_PACKS[pack].tools.includes(name)) return pack;
  }
  for (const pack of PACK_NAMES) {
    if (TOOL_PACKS[pack].patterns?.some((re) => re.test(name))) return pack;
  }
  return null;
}

/**
 * The pack to preload for the surface the person is on. Keys are the
 * workspace atlas modes (`parsePageContext`); a `<tab>:<sub>` id resolves by
 * its tab. Unknown surfaces preload nothing.
 */
export const SURFACE_PACKS: Readonly<Record<string, LoadablePack>> = {
  grants: 'grants',
  verification: 'grants',
  financials: 'finances',
  donors: 'finances',
  programs: 'programs',
  events: 'programs',
  'discovery-map': 'programs',
  settings: 'connectors',
};

export function packForSurface(surface: string | null | undefined): LoadablePack | null {
  if (typeof surface !== 'string') return null;
  const root = surface.trim().toLowerCase().split(':')[0] ?? '';
  return Object.prototype.hasOwnProperty.call(SURFACE_PACKS, root) ? SURFACE_PACKS[root] : null;
}

/**
 * Prompt words that preload a pack. The programs words include how nonprofits
 * name their events (brunch, luncheon, auction, walk-a-thon) and how people ask
 * about dates (a weekday, the calendar), so "Plan our spring donor brunch" or
 * "Is Saturday Feb 20 open?" asked from Home offers event-create and
 * check_org_calendar without a load_tools round (T18). A nonprofit fact.
 */
const PROMPT_PACK_PATTERNS: Readonly<Record<LoadablePack, RegExp>> = {
  grants:
    /\b(?:onboard\w*|grants?|funders?|foundations?|rfps?|nofos?|lois?|proposals?|applications?|awards?|allocations?|solicitations?|philanthrop\w*|verif\w*|complian\w*|attest\w*|990|form\s+990|audits?|filings?|governance)\b/i,
  finances:
    /\b(?:onboard\w*|budgets?|spend(?:ing)?|spent|cash|runway|burn(?:\s+rate)?|expenses?|transactions?|financ\w*|money|revenues?|deficits?|surplus|reconcil\w*|payroll|books|overhead|vendors?|funds?|restricted|unrestricted|donors?|donat\w*|gifts?|giving|gave|contribut\w*|lybunt|sybunt|lapsed|unthanked|thank(?:\s+you)?|acknowledg\w*|steward\w*|pledges?|appeals?|supporters?|board\s+pack|reporting\s+readiness)\b/i,
  programs:
    /\b(?:onboard\w*|set\s+up|workspaces?|widgets?|ui\s+surfaces?|data\s+ports?|missions?|atlas|invit\w*|assign\w*|teammates?|public\s+profile|public\s+context|caseloads?|cases?|programs?|services?|beneficiar\w*|participants?|outcomes?|impact|cohorts?|curricul\w*|enroll\w*|campaigns?|events?|galas?|tickets?|rsvps?|brunch(?:es)?|luncheons?|dinners?|receptions?|fundrais\w*|auctions?|walk-?a-?thons?|fun\s+runs?|5k|open\s+house|calendars?|schedul\w*|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekends?|volunteers?|shifts?|giving\s+map|nearby\s+orgs?|world\s+lens|map\s+visibility|map\s+presence)\b/i,
  connectors:
    /\b(?:monitors?|automat\w*|background\s+tasks?|sandbox\w*|calculat\w*|csvs?|brows\w*|urls?|https?|web\s+pages?|skill\s+builder|portable\s+export|record\s+export|connect\w*|integrat\w*|sync\w*|quickbooks|qbo|plaid|salesforce|bloomerang|little\s+green\s+light|lgl|givebutter|stripe|submittable|instrumentl|google\s*drive|gdrive|gmail|slack|dropbox|sharepoint|onedrive|outlook|crm|bank\s+feed)\b/i,
};

/**
 * Resolve every loadable domain pack matched by the user's prompt, in canonical
 * `LOADABLE_PACKS` order. Multi-domain prompts return the union of all matched
 * packs; single-domain prompts return only their pack; generic/setup prompts
 * return `[]` so the turn starts with `core` + `load_tools` only.
 */
export function packsForPrompt(prompt: string | null | undefined): LoadablePack[] {
  if (typeof prompt !== 'string') return [];
  const text = prompt.trim();
  if (text.length === 0) return [];
  return LOADABLE_PACKS.filter((pack) => PROMPT_PACK_PATTERNS[pack].test(text));
}
