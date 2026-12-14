/**
 * Relationship-based tool and action gate for Phil (pure).
 *
 * Maps a caller's relationship with a workspace (Field Worker, Volunteer,
 * Intern, Staff, Manager, Finance/Department Director, Board Member, Admin,
 * Executive Director, Foundation Representative, Donor, Government Official)
 * to the read tools, packs, and governed staging actions Phil may offer on
 * their turn.
 *
 * Pure data and functions; no I/O, no `any`, no em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import { packForTool, type PackName } from './packs.ts';
import { derivedStageTiers } from '../../lam/tools/derived/lists.ts';

export type RelationshipCallerScope = 'workspace' | 'donor_portal' | 'public';

export interface RelationshipToolContext {
  role?: string | null;
  roleTier?: number;
  capabilities?: readonly string[] | null;
  allowedTabs?: readonly string[] | null;
  callerScope?: RelationshipCallerScope;
}

/** Role seniority ladder (0 = ED/founder, 6 = intern, 99 = external/unknown). */
export const RELATIONSHIP_ROLE_TIER: Readonly<Record<string, number>> = {
  founder: 0,
  owner: 0,
  executive_director: 0,
  board_chair: 0,
  admin: 1,
  board_member: 1,
  director: 2,
  development_director: 2,
  program_director: 2,
  finance: 2,
  operations: 2,
  manager: 3,
  grants_manager: 3,
  case_manager: 3,
  supervisor: 3,
  staff: 4,
  member: 4,
  field_worker: 4,
  caseworker: 4,
  program_coordinator: 4,
  volunteer: 5,
  intern: 6,
};

export function getRelationshipRoleTier(role?: string | null): number {
  if (!role) return 99;
  const clean = role.trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(RELATIONSHIP_ROLE_TIER, clean)) return 99;
  return RELATIONSHIP_ROLE_TIER[clean];
}

/**
 * Default workspace capabilities implied by a role when `nonprofit_team.capabilities`
 * is null/unset (explicit `[]` on Tier-0 unverified seats stays `[]`).
 */
export function defaultCapabilitiesForRole(role?: string | null): readonly string[] {
  const key = (role ?? '').trim().toLowerCase();
  if (key === 'founder' || key === 'owner' || key === 'executive_director' || key === 'admin') {
    return [
      'feature:financial_command_center',
      'feature:grant_orchestrator',
      'feature:impact_crm',
      'feature:campaign_manager',
      'feature:volunteer_management',
      'feature:team_management',
      'feature:settings_admin',
    ];
  }
  if (key === 'board_chair' || key === 'board_member') {
    return ['feature:financial_command_center', 'feature:grant_orchestrator', 'feature:impact_crm'];
  }
  if (key === 'finance' || key === 'development_director' || key === 'operations') {
    return ['feature:financial_command_center', 'feature:grant_orchestrator'];
  }
  if (
    key === 'program_director' ||
    key === 'director' ||
    key === 'manager' ||
    key === 'grants_manager' ||
    key === 'case_manager' ||
    key === 'supervisor'
  ) {
    return ['feature:grant_orchestrator', 'feature:impact_crm', 'feature:volunteer_management'];
  }
  if (
    key === 'staff' ||
    key === 'member' ||
    key === 'caseworker' ||
    key === 'program_coordinator'
  ) {
    return ['feature:grant_orchestrator', 'feature:impact_crm'];
  }
  if (key === 'field_worker') {
    return ['feature:impact_crm'];
  }
  return [];
}

/**
 * Maximum role tier (lowest seniority) allowed to stage each governed write or
 * mutation tool. Tools absent from this map are read-only or navigation tools.
 * The literal entries are the pre-F3 set; a tool declared after F3 adds its
 * own `stageTier` (absent means 0, the most senior seats only).
 */
export const ACTION_TOOL_MAX_ROLE_TIER: Readonly<Record<string, number>> = {
  // Tier <= 1: ED, Founder, Owner, Board Chair, Admin
  'team-invite': 1,
  mission_edit: 1,
  mission_seed: 1,
  stage_mission_seed: 1,
  stage_mission_edit: 1,
  set_public_context_enabled: 1,
  grant_approve: 1,
  grant_approval: 1,
  grant_submit: 1,
  skill_builder: 1,
  stage_monitor_commit: 1,
  retire_monitor_commit: 1,
  // Tier <= 2: Finance, Development, Program & Operations Directors
  record_awarded_grant: 2,
  propose_grant_allocation: 2,
  expense_categorize: 2,
  stage_expense_category: 2,
  payroll_allocate: 2,
  transaction_match: 2,
  'sid-expense-intake': 2,
  'sid-overhead-setup': 2,
  'sid-vendor-add': 2,
  'donor-add': 2,
  'program-artifact-approve': 2,
  'program-artifact-publish': 2,
  set_program_public_visibility: 2,
  set_campaign_map_visibility: 2,
  stage_workspace_create: 2,
  stage_data_port_create: 2,
  // Tier <= 3: Managers & Grant Writers
  stage_widget_create: 3,
  stage_ui_surface_create: 3,
  'grant-create': 3,
  'grant-save-to-workspace': 3,
  grant_draft: 3,
  grant_outcome: 3,
  draft_grant_application: 3,
  draft_loi: 3,
  'create-application-folder': 3,
  'generate-loi-docx': 3,
  'campaign-create': 3,
  'member-task-assign': 3,
  draft_appeal: 3,
  draft_stewardship_message: 3,
  // Tier <= 4: Staff & Field Workers
  'program-create': 4,
  'event-create': 4,
  'volunteer-opportunity-create': 4,
  draft_volunteer_confirmation: 4,
  ...derivedStageTiers(),
};

/** Public/statutory & verification read tools safe for Foundation Reps and Govt Officials. */
export const PUBLIC_STAKEHOLDER_TOOLS: ReadonlySet<string> = new Set([
  'send_to_user',
  'get_verification_status',
  'list_verification_attestations',
  'get_map_presence',
  'list_nearby_orgs',
  'discover_volunteer_opportunities',
  'search_nonprofits',
  'get_nonprofit_profile',
  'world_indicator',
  'world_rank',
  'world_places_where',
  'world_who_works_here',
  'map_focus',
  'search_public_web',
  'browse_public_page',
  'search_sector_knowledge',
]);

/** Authenticated Donor Portal read tools (donor's own gifts/receipts + public org updates). */
export const DONOR_PORTAL_ALLOWED_TOOLS: ReadonlySet<string> = new Set([
  ...PUBLIC_STAKEHOLDER_TOOLS,
  'load_tools',
  'list_my_donations',
  'list_my_tax_receipts',
  'list_supported_org_updates',
  'prepare_giving_link',
]);

/** Board-level fiduciary finance & donor rollup tools (no day-to-day coding or call-list writes). */
export const BOARD_GOVERNANCE_FINANCE_TOOLS: ReadonlySet<string> = new Set([
  'get_board_money_pack',
  'get_burn_summary',
  'get_reporting_readiness',
  'get_program_cost_snapshot',
  'list_funds',
  'list_budgets',
  'get_finance_health',
  'get_functional_expense_split',
  'get_grant_spend',
  'get_giving_summary',
]);

/** Read tools allowed for Volunteers (Tier 5) and Interns (Tier 6). */
export const VOLUNTEER_ALLOWED_TOOLS: ReadonlySet<string> = new Set([
  'send_to_user',
  'load_tools',
  'navigate_user',
  'open_record',
  'search_org_knowledge',
  'open_passage',
  'search_sector_knowledge',
  'list_active_programs',
  'get_program_detail',
  'list_recent_events',
  'check_org_calendar',
  'list_volunteers',
  'discover_volunteer_opportunities',
  'prepare_giving_link',
  'search_nonprofits',
  'get_nonprofit_profile',
  'list_coordination_loops',
  'get_map_presence',
  'list_nearby_orgs',
  'world_indicator',
  'world_rank',
  'world_places_where',
  'world_who_works_here',
  'map_focus',
]);

/**
 * Decide whether a single tool or capability name is permitted for the caller's
 * relationship with the workspace. Pure.
 */
export function isToolAllowedForRelationship(
  toolName: string,
  ctx: RelationshipToolContext,
): boolean {
  const scope = ctx.callerScope ?? 'workspace';
  const role = (ctx.role ?? '').trim().toLowerCase();

  // 1. External doors: Donor Portal, Foundation Representative, Govt Official
  if (scope === 'donor_portal' || role === 'donor') {
    return DONOR_PORTAL_ALLOWED_TOOLS.has(toolName);
  }
  if (scope === 'public' || role === 'foundation_representative' || role === 'govt_official') {
    return PUBLIC_STAKEHOLDER_TOOLS.has(toolName);
  }

  // Fail closed when workspace role is missing, whitespace-only, or unrecognized.
  if (!role || !Object.prototype.hasOwnProperty.call(RELATIONSHIP_ROLE_TIER, role)) {
    return false;
  }

  const tier = ctx.roleTier ?? getRelationshipRoleTier(role);

  // 2. Action-tool seniority floor: nobody can stage an action above their tier.
  const requiredActionTier = ACTION_TOOL_MAX_ROLE_TIER[toolName];
  if (requiredActionTier !== undefined && tier > requiredActionTier) {
    return false;
  }

  // 3. Volunteers (Tier 5) & Interns (Tier 6): strictly scoped to volunteer/program read tools.
  if (tier >= 5) {
    return VOLUNTEER_ALLOWED_TOOLS.has(toolName);
  }

  // 4. Field Workers (Tier 4 field delivery): scoped to core + programs/events unless granted
  //    explicit finance or grant capabilities.
  if (role === 'field_worker') {
    const caps = ctx.capabilities ?? [];
    const pack: PackName | null = packForTool(toolName);
    if (pack === 'finances' && !caps.includes('feature:financial_command_center')) {
      return false;
    }
    if (pack === 'grants' && !caps.includes('feature:grant_orchestrator')) {
      return false;
    }
    if (pack === 'connectors') {
      return false;
    }
  }

  // 5. Board Members & Board Chairs: fiduciary finance/grant oversight without operational
  //    expense-coding or individual donor call-list tools.
  if (role === 'board_member' || role === 'board_chair') {
    const pack: PackName | null = packForTool(toolName);
    if (pack === 'finances') {
      return BOARD_GOVERNANCE_FINANCE_TOOLS.has(toolName);
    }
  }

  return true;
}

/** Filter a list of ProviderTools by the caller's workspace relationship. Pure. */
export function filterToolsForRelationship<T extends { name: string }>(
  tools: readonly T[],
  ctx: RelationshipToolContext,
): T[] {
  return tools.filter((t) => isToolAllowedForRelationship(t.name, ctx));
}

/** Honest role-boundary refusal sentence when a tool is outside the caller's relationship tier. */
export function relationshipRefusalSentence(
  toolName: string,
  ctx: RelationshipToolContext,
): string {
  if (ctx.callerScope === 'donor_portal' || (ctx.role ?? '').trim().toLowerCase() === 'donor') {
    return `This ${toolName} lookup is internal to the nonprofit staff workspace and is not available in the Donor Portal.`;
  }
  const roleLabel = (ctx.role ?? 'current').replace(/_/g, ' ');
  const requiredTier = ACTION_TOOL_MAX_ROLE_TIER[toolName];
  if (requiredTier !== undefined) {
    return (
      `Your ${roleLabel} role cannot stage ${toolName} directly in this workspace. ` +
      'Ask a manager, director, or administrator with approval authority.'
    );
  }
  return (
    `Your ${roleLabel} seat does not include ${toolName} in this workspace. ` +
    'An administrator can update your role or tab permissions in Team settings.'
  );
}

export type { ProviderTool };
