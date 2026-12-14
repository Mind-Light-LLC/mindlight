import { isDashboardLeadershipRole } from './nonprofitTeamRoles';
import { TEAM_INVITE_CAPABILITY, TEAM_ROLE_TIER } from './teamRoleTiers';
import {
  mergeImplicitDashboardTabs,
  normalizeStaffDashboardAllowlist,
} from './workspaceDashboardAllowlist';

export type RelationshipAccessDoor = 'workspace' | 'donor_portal' | 'public';

export type WorkspaceRelationshipPersona =
  | 'founder'
  | 'owner'
  | 'executive_director'
  | 'board_chair'
  | 'admin'
  | 'board_member'
  | 'director'
  | 'development_director'
  | 'program_director'
  | 'finance'
  | 'operations'
  | 'manager'
  | 'staff'
  | 'member'
  | 'field_worker'
  | 'volunteer'
  | 'intern'
  | 'foundation_representative'
  | 'donor'
  | 'govt_official';

export interface RelationshipAccessPreset {
  persona: WorkspaceRelationshipPersona;
  label: string;
  door: RelationshipAccessDoor;
  /** Seniority rank (0 = ED/founder, 6 = intern, 99 = external non-seat). */
  roleTier: number;
  /** Role stored in `public.nonprofit_team.role` (null for external non-seat personas). */
  canonicalDbRole: string | null;
  /** Default workspace capabilities when a seat is provisioned with this relationship. */
  defaultCapabilities: readonly string[];
  /**
   * Default dashboard tab allowlist for this relationship:
   * - `null` means full sidebar (governed by plan tier + capabilities)
   * - `string[]` scopes the sidebar to the relevant operational or governance surface
   */
  defaultAllowedTabs: readonly string[] | null;
  /** Highest sensitivity action tier this relationship can stage (lower = more authority; null = none). */
  maxStageableRoleTier: number | null;
  /** Default human approver role when this persona stages a governed proposal. */
  approverRole: string | null;
  /** External/statutory or internal data domains visible to this relationship. */
  visibleDataScopes: readonly string[];
}

const ALL_WORKSPACE_CAPABILITIES: readonly string[] = [
  'feature:core_dashboard',
  'feature:impact_crm',
  'feature:financial_command_center',
  'feature:grant_orchestrator',
  'feature:discovery_map',
  'feature:campaign_manager',
  'feature:team_management',
  'feature:volunteer_management',
  'feature:video_portal',
  'feature:impact_reporting',
  'feature:phil_ai',
  'feature:settings_admin',
];

const BOARD_GOVERNANCE_CAPS: readonly string[] = [
  'feature:core_dashboard',
  'feature:financial_command_center',
  'feature:grant_orchestrator',
  'feature:impact_crm',
  'feature:impact_reporting',
  'feature:phil_ai',
];

const PROGRAM_LEAD_CAPS: readonly string[] = [
  'feature:core_dashboard',
  'feature:grant_orchestrator',
  'feature:impact_crm',
  'feature:campaign_manager',
  'feature:volunteer_management',
  'feature:impact_reporting',
  'feature:phil_ai',
];

const STAFF_DEFAULT_CAPS: readonly string[] = [
  'feature:core_dashboard',
  'feature:grant_orchestrator',
  'feature:impact_crm',
  'feature:phil_ai',
];

const LEADERSHIP_SCOPES: readonly string[] = [
  'finances',
  'donors',
  'grants',
  'programs',
  'volunteers',
  'compliance',
  'compensated_director_compliance',
  'settings',
];

const BOARD_SCOPES: readonly string[] = [
  'board_money_pack',
  'restricted_funds',
  'grants',
  'programs',
  'compliance',
  'compensated_director_compliance',
];

const BOARD_TABS: readonly string[] = ['home', 'phil', 'financials', 'grants', 'programs'];
const FIELD_TABS: readonly string[] = ['home', 'phil', 'programs', 'events'];
const FINANCE_CAPS: readonly string[] = [
  'feature:core_dashboard',
  'feature:financial_command_center',
  'feature:grant_orchestrator',
  'feature:phil_ai',
];
const DEV_DIRECTOR_CAPS: readonly string[] = [
  ...FINANCE_CAPS,
  'feature:campaign_manager',
  'feature:impact_crm',
];
const OPS_CAPS: readonly string[] = [
  ...FINANCE_CAPS,
  'feature:impact_crm',
  'feature:volunteer_management',
];
const FIELD_CAPS: readonly string[] = [
  'feature:core_dashboard',
  'feature:impact_crm',
  'feature:impact_reporting',
  'feature:phil_ai',
];
const MINIMAL_CAPS: readonly string[] = ['feature:core_dashboard', 'feature:phil_ai'];
const ADMIN_SCOPES: readonly string[] = [
  'finances',
  'donors',
  'grants',
  'programs',
  'volunteers',
  'compliance',
  'settings',
];
const PROGRAM_SCOPES: readonly string[] = ['programs', 'grants', 'volunteers', 'events', 'impact'];
const STAFF_SCOPES: readonly string[] = ['programs', 'grants', 'events'];

function workspacePreset(
  persona: WorkspaceRelationshipPersona,
  label: string,
  roleTier: number,
  defaultCapabilities: readonly string[],
  defaultAllowedTabs: readonly string[] | null,
  approverRole: string | null,
  visibleDataScopes: readonly string[],
  overrides?: Partial<RelationshipAccessPreset>,
): RelationshipAccessPreset {
  return {
    persona,
    label,
    door: 'workspace',
    roleTier,
    canonicalDbRole: persona,
    defaultCapabilities,
    defaultAllowedTabs,
    maxStageableRoleTier: roleTier <= 4 ? roleTier : null,
    approverRole,
    visibleDataScopes,
    ...overrides,
  };
}

function externalPreset(
  persona: WorkspaceRelationshipPersona,
  label: string,
  door: RelationshipAccessDoor,
  visibleDataScopes: readonly string[],
): RelationshipAccessPreset {
  return {
    persona,
    label,
    door,
    roleTier: 99,
    canonicalDbRole: null,
    defaultCapabilities: [],
    defaultAllowedTabs: [],
    maxStageableRoleTier: null,
    approverRole: null,
    visibleDataScopes,
  };
}

export const RELATIONSHIP_ACCESS_PRESETS: Readonly<
  Record<WorkspaceRelationshipPersona, RelationshipAccessPreset>
> = {
  founder: workspacePreset(
    'founder',
    'Founder',
    0,
    ALL_WORKSPACE_CAPABILITIES,
    null,
    null,
    LEADERSHIP_SCOPES,
  ),
  owner: workspacePreset(
    'owner',
    'Owner',
    0,
    ALL_WORKSPACE_CAPABILITIES,
    null,
    null,
    LEADERSHIP_SCOPES,
  ),
  executive_director: workspacePreset(
    'executive_director',
    'Executive Director',
    0,
    ALL_WORKSPACE_CAPABILITIES,
    null,
    null,
    LEADERSHIP_SCOPES,
  ),
  board_chair: workspacePreset(
    'board_chair',
    'Board Chair',
    0,
    BOARD_GOVERNANCE_CAPS,
    BOARD_TABS,
    null,
    BOARD_SCOPES,
  ),
  admin: workspacePreset(
    'admin',
    'Administrator',
    1,
    ALL_WORKSPACE_CAPABILITIES,
    null,
    'executive_director',
    ADMIN_SCOPES,
  ),
  board_member: workspacePreset(
    'board_member',
    'Board Member',
    1,
    BOARD_GOVERNANCE_CAPS,
    BOARD_TABS,
    'executive_director',
    BOARD_SCOPES,
  ),
  finance: workspacePreset(
    'finance',
    'Finance Director',
    2,
    FINANCE_CAPS,
    ['home', 'phil', 'financials', 'donors', 'grants', 'files'],
    'executive_director',
    ['finances', 'donors', 'grants', 'restricted_funds'],
  ),
  development_director: workspacePreset(
    'development_director',
    'Development Director',
    2,
    DEV_DIRECTOR_CAPS,
    null,
    'executive_director',
    ['donors', 'grants', 'finances', 'campaigns', 'programs'],
  ),
  program_director: workspacePreset(
    'program_director',
    'Program Director',
    2,
    PROGRAM_LEAD_CAPS,
    null,
    'executive_director',
    PROGRAM_SCOPES,
  ),
  director: workspacePreset(
    'director',
    'Director',
    2,
    PROGRAM_LEAD_CAPS,
    null,
    'executive_director',
    PROGRAM_SCOPES,
  ),
  operations: workspacePreset(
    'operations',
    'Operations Director',
    2,
    OPS_CAPS,
    null,
    'executive_director',
    ['finances', 'programs', 'grants', 'volunteers', 'events'],
  ),
  manager: workspacePreset('manager', 'Manager', 3, PROGRAM_LEAD_CAPS, null, 'director', [
    'programs',
    'grants',
    'volunteers',
    'events',
    'campaigns',
  ]),
  staff: workspacePreset('staff', 'Staff', 4, STAFF_DEFAULT_CAPS, null, 'director', STAFF_SCOPES),
  member: workspacePreset(
    'member',
    'Team Member',
    4,
    STAFF_DEFAULT_CAPS,
    null,
    'director',
    STAFF_SCOPES,
  ),
  field_worker: workspacePreset(
    'field_worker',
    'Field Worker',
    4,
    FIELD_CAPS,
    FIELD_TABS,
    'program_director',
    ['programs', 'events', 'field_intake', 'impact'],
    { canonicalDbRole: 'staff' },
  ),
  volunteer: workspacePreset('volunteer', 'Volunteer', 5, MINIMAL_CAPS, FIELD_TABS, 'manager', [
    'programs',
    'events',
    'assigned_shifts',
  ]),
  intern: workspacePreset('intern', 'Intern', 6, MINIMAL_CAPS, FIELD_TABS, 'manager', [
    'programs',
    'events',
  ]),
  foundation_representative: externalPreset(
    'foundation_representative',
    'Foundation Representative',
    'public',
    ['public_profile', 'verification_attestations', 'published_programs', 'approved_grant_packets'],
  ),
  donor: externalPreset('donor', 'Donor', 'donor_portal', [
    'own_gifts',
    'tax_receipts',
    'published_programs',
    'public_profile',
  ]),
  govt_official: externalPreset('govt_official', 'Government Official', 'public', [
    'irs_bmf_990',
    'ca_ag_rrf1',
    'ein_verification',
    'verification_attestations',
    'published_programs',
  ]),
};

export function getRelationshipAccessPreset(role?: string | null): RelationshipAccessPreset | null {
  if (!role) return null;
  const key = role.trim().toLowerCase() as WorkspaceRelationshipPersona;
  return RELATIONSHIP_ACCESS_PRESETS[key] ?? null;
}

/**
 * Normalize UI/persona role aliases to the canonical role string persisted in
 * `public.nonprofit_team.role` so `public.nonprofit_team_role_tier` in SQL
 * resolves the expected tier without a schema migration.
 */
export function normalizeDbTeamRole(role?: string | null): string {
  const clean = (role ?? '').trim().toLowerCase();
  const preset = getRelationshipAccessPreset(clean);
  if (preset?.canonicalDbRole) return preset.canonicalDbRole;
  return clean || 'staff';
}

export function getRelationshipRoleTier(role?: string | null, fallback = 99): number {
  if (!role || role === 'none') return fallback;
  const clean = role.trim().toLowerCase();
  const preset = getRelationshipAccessPreset(clean);
  if (preset) return preset.roleTier;
  return TEAM_ROLE_TIER[clean] ?? fallback;
}

export function canInviteRelationshipRole(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined,
  actorCapabilities: readonly string[] = [],
): boolean {
  const actorTier = getRelationshipRoleTier(actorRole);
  if (!Number.isFinite(actorTier)) return false;
  const targetTier = getRelationshipRoleTier(targetRole);
  if (actorTier <= 1) return targetTier >= actorTier;
  return actorCapabilities.includes(TEAM_INVITE_CAPABILITY) && targetTier > actorTier;
}

/**
 * Resolve the effective workspace capability set for a team member.
 * - When `explicitCapabilities` is a non-null array (including `[]` for Tier-0
 *   provisional unverified seats), that explicit list is respected verbatim.
 * - When `explicitCapabilities` is null/undefined, falls back to the role
 *   preset's `defaultCapabilities`.
 */
export function resolveEffectiveTeamCapabilities(
  role?: string | null,
  explicitCapabilities?: readonly string[] | null,
): string[] {
  if (Array.isArray(explicitCapabilities)) {
    return explicitCapabilities.filter((cap): cap is string => typeof cap === 'string');
  }
  const preset = getRelationshipAccessPreset(role);
  return preset ? [...preset.defaultCapabilities] : [];
}

/**
 * Resolve the effective sidebar tab allowlist for a workspace relationship:
 * 1. External volunteer (not on `nonprofit_team`): uses `volunteerAllowedTabs`
 *    (fallback `['phil']`) merged with implicit tabs.
 * 2. Leadership (`owner`, `founder`, `executive_director`, `admin`): always `null`
 *    (full sidebar; governed by plan tier and capability flags).
 * 3. Explicit per-member `dashboard_allowed_tabs` array on `nonprofit_team`:
 *    normalized with `normalizeStaffDashboardAllowlist`.
 * 4. Volunteer seat on `nonprofit_team` with no per-member override: uses
 *    `volunteerAllowedTabs` if non-empty, else the `volunteer` preset's
 *    `defaultAllowedTabs`.
 * 5. Role preset `defaultAllowedTabs` (e.g. `board_member`, `field_worker`,
 *    `finance`, `intern`): normalized with `normalizeStaffDashboardAllowlist`.
 */
export function resolveRoleDashboardAllowlist(params: {
  role?: string | null;
  explicitAllowedTabs?: readonly string[] | null;
  volunteerAllowedTabs?: readonly string[] | null;
  isExternalVolunteer?: boolean;
}): string[] | null {
  const { role, explicitAllowedTabs, volunteerAllowedTabs, isExternalVolunteer } = params;
  if (isExternalVolunteer) {
    const raw = Array.isArray(volunteerAllowedTabs) ? [...volunteerAllowedTabs] : [];
    return mergeImplicitDashboardTabs(raw.length > 0 ? raw : ['phil']);
  }
  if (isDashboardLeadershipRole(role)) {
    return null;
  }
  if (Array.isArray(explicitAllowedTabs)) {
    return normalizeStaffDashboardAllowlist([...explicitAllowedTabs]);
  }
  if (role?.trim().toLowerCase() === 'volunteer' && Array.isArray(volunteerAllowedTabs)) {
    if (volunteerAllowedTabs.length > 0) {
      return mergeImplicitDashboardTabs([...volunteerAllowedTabs]);
    }
  }
  const preset = getRelationshipAccessPreset(role);
  if (preset && Array.isArray(preset.defaultAllowedTabs)) {
    return normalizeStaffDashboardAllowlist([...preset.defaultAllowedTabs]);
  }
  return null;
}
