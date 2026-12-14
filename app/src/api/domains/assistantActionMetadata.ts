/**
 * Write/draft metadata, the capability gate, and small helpers for assistant
 * action orchestration.
 */

import api from '@api/client';
import {
  declaredAccessRequirements,
  declaredCapabilityKeys,
  declaredClientWrites,
} from './assistantActions/metadata/mod';

type ApprovalRouteMessageHint = {
  approver?: {
    assignment?: { profile_id?: string | null };
    position?: { title?: string | null };
  };
};

/**
 * The literal entries in `WRITE_ACTIONS`, `ACTION_CAPABILITY_KEYS` and
 * `ACTION_ACCESS_REQUIREMENTS` are the pre-F3 tools. A Phil tool declared after
 * cell F3 adds its client half in `assistantActions/metadata/<area>.ts`, and
 * the three maps append it from there.
 */
export const WRITE_ACTIONS = new Set([
  'event-create',
  'donor-add',
  'grant-create',
  'grant-save-to-workspace',
  'campaign-create',
  'program-create',
  'program-surface-edit',
  'program-artifact-approve',
  'program-artifact-publish',
  'team-invite',
  'volunteer-opportunity-create',
  'sid-expense-intake',
  'sid-vendor-add',
  'sid-overhead-setup',
  'member-task-assign',
  'create-application-folder',
  'generate-loi-docx',
  'letter-send',
  'stewardship-send',
  'mailer-send',
  ...declaredClientWrites(),
]);

/** Human-readable assistant name mapping */
export const ASSISTANT_NAMES = {
  events: 'Phil',
  donors: 'Phil',
  grants: 'Phil',
  campaigns: 'Phil',
  financial: 'Phil',
  team: 'Phil',
  programs: 'Phil',
  volunteers: 'Phil',
} as const;

export const ACTION_CAPABILITY_KEYS: Record<string, string> = {
  'event-create': 'events.publish',
  'donor-add': 'donors.record',
  'grant-create': 'grants.submission',
  'grant-discovery-intake': 'grants.prefs',
  'grant-save-to-workspace': 'grants.submission',
  'campaign-create': 'campaigns.publish',
  'program-create': 'programs.delivery',
  'program-surface-edit': 'programs.delivery',
  'program-artifact-approve': 'programs.delivery',
  'program-artifact-publish': 'programs.delivery',
  'team-invite': 'team.members.manage',
  'volunteer-opportunity-create': 'volunteers.intake',
  'sid-expense-intake': 'financials.expenses',
  'sid-vendor-add': 'financials.vendors',
  'sid-overhead-setup': 'financials.overhead',
  'member-task-assign': 'operations.routing',
  'create-application-folder': 'grants.application',
  'generate-loi-docx': 'grants.loi',
  'letter-send': 'communications.send',
  'stewardship-send': 'communications.send',
  'mailer-send': 'communications.send',
  ...declaredCapabilityKeys(),
};

/**
 * ── Capability enforcement ────────────────────────────────────────────────
 *
 * `ACTION_CAPABILITY_KEYS` above is the APPROVAL-ROUTING vocabulary: it names
 * the seat that should sign off a drafted action. It was never an access check,
 * and until now nothing read it as one, so role did not gate writes at all.
 *
 * `ACTION_ACCESS_REQUIREMENTS` is the access half. For every gated action it
 * names two things the DATABASE already knows:
 *   - `featureCapability`: the `feature:*` key checked by
 *     `public.user_has_capability`, chosen to mirror the RLS policy that already
 *     guards the table the action writes to (donations and the sid-* financial
 *     writes are `feature:financial_command_center`, grants are
 *     `feature:grant_orchestrator`, and so on).
 *   - `maxRoleTier`: a seniority floor on `public.nonprofit_team_role_tier`
 *     (0 = most senior, 99 = unknown role). The breakpoints are the ones
 *     `public.nonprofit_team_default_capabilities` already uses: <= 1 leadership,
 *     <= 3 manager, <= 4 staff.
 *
 * This is deliberately not a new policy ladder. Both halves must pass, so an
 * explicit settings grant can still widen access within a tier (the documented
 * `feature:team_management` path for a director), but it can never lift someone
 * past the floor for financial or approval-shaped actions.
 */
type ActionAccessRequirement = {
  featureCapability: string;
  maxRoleTier: number;
};

const ACTION_ACCESS_REQUIREMENTS: Record<string, ActionAccessRequirement> = {
  // nonprofit_events is membership-gated in RLS with no feature key of its own,
  // so core_dashboard (held by every active member) plus the tier floor is what
  // separates staff from a volunteer or intern.
  'event-create': { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  'member-task-assign': { featureCapability: 'feature:core_dashboard', maxRoleTier: 3 },
  // donor-add writes a `donations` row, and donations RLS requires
  // financial_command_center. Recording money is not a staff-tier act.
  'donor-add': { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  'sid-expense-intake': { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  'sid-vendor-add': { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  'sid-overhead-setup': { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  'grant-create': { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  'grant-discovery-intake': { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  'grant-save-to-workspace': { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  'create-application-folder': { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  'generate-loi-docx': { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  'campaign-create': { featureCapability: 'feature:campaign_manager', maxRoleTier: 3 },
  'program-create': { featureCapability: 'feature:impact_crm', maxRoleTier: 4 },
  // Adding a tool to a program's own surface is drafting-tier work, same as
  // creating the program it belongs to.
  'program-surface-edit': { featureCapability: 'feature:impact_crm', maxRoleTier: 4 },
  // Approving and publishing a program artifact are decisions, not drafting.
  'program-artifact-approve': { featureCapability: 'feature:impact_crm', maxRoleTier: 2 },
  'program-artifact-publish': { featureCapability: 'feature:impact_crm', maxRoleTier: 2 },
  'team-invite': { featureCapability: 'feature:team_management', maxRoleTier: 4 },
  'volunteer-opportunity-create': {
    featureCapability: 'feature:volunteer_management',
    maxRoleTier: 4,
  },
  // Outbound mail leaves the workspace under the org's name.
  'letter-send': { featureCapability: 'feature:impact_crm', maxRoleTier: 3 },
  'stewardship-send': { featureCapability: 'feature:impact_crm', maxRoleTier: 3 },
  // A mailer is the same outbound act at audience scale; same floor as the
  // single-recipient sends, and (deliberately unclassified in philAutonomy) it
  // always drafts for approval at every autonomy level.
  'mailer-send': { featureCapability: 'feature:impact_crm', maxRoleTier: 3 },
  ...declaredAccessRequirements(),
};

/**
 * Handlers that run ungated: the read-only handlers that existed before cell
 * F3. Frozen. Every other handler name is capability gated, so a handler added
 * without metadata is denied as `unmapped_action` instead of running with no
 * role or capability check (fail closed).
 */
// prettier-ignore
export const PRE_F3_UNGATED_ACTIONS: ReadonlySet<string> = new Set([
  'campaign-list', 'campaign-progress', 'donor-giving-trends', 'donor-list', 'event-list',
  'event-list-rsvps', 'financial-budget', 'financial-funds', 'financial-transactions',
  'grant-discover-for-nonprofit', 'grant-draft-proposal', 'grant-list', 'program-list',
  'propose_donor_thank_you', 'propose_expense_attribution', 'team-chart', 'team-list',
]);

export type ActionCapabilityRequirement = ActionAccessRequirement & { capabilityKey: string };

/**
 * Actions the gate applies to: every write, anything carrying a routing key,
 * and every other name outside the pre-F3 ungated read handlers, which covers
 * every tool declared after F3 (fail closed). `execute` refuses a name with no handler before
 * it reaches the gate, so only real handlers are affected.
 */
export function isCapabilityGatedAction(actionName: string): boolean {
  return (
    WRITE_ACTIONS.has(actionName) ||
    actionName in ACTION_CAPABILITY_KEYS ||
    !PRE_F3_UNGATED_ACTIONS.has(actionName)
  );
}

/** Null means "no mapped capability", which the gate treats as a denial. */
export function resolveActionCapability(actionName: string): ActionCapabilityRequirement | null {
  const capabilityKey = ACTION_CAPABILITY_KEYS[actionName];
  const requirement = ACTION_ACCESS_REQUIREMENTS[actionName];
  if (!capabilityKey || !requirement) return null;
  return { capabilityKey, ...requirement };
}

export type CapabilityDenialReason =
  | 'unmapped_action'
  | 'no_workspace'
  | 'not_an_active_member'
  | 'missing_capability'
  | 'role_tier_too_low';

/**
 * Flat rather than a discriminated union on purpose: this repo compiles with
 * `strict: false`, which does not narrow `{ allowed: true } | { allowed: false }`
 * reliably. `message` is always a string so a caller can render it verbatim.
 */
export type CapabilityDecision = {
  allowed: boolean;
  /** Populated only when `allowed` is false. */
  reason: CapabilityDenialReason | null;
  /** Populated only when `allowed` is false. Safe to show to the user. */
  message: string;
};

const ALLOWED: CapabilityDecision = { allowed: true, reason: null, message: '' };

function deny(reason: CapabilityDenialReason, message: string): CapabilityDecision {
  return { allowed: false, reason, message };
}

/**
 * `public.user_has_capability` is the right primitive for the capability half:
 * it is SECURITY DEFINER, resolves `auth.uid()` itself, and already requires
 * `status = 'active'` on the nonprofit_team row, so a deactivated member holding
 * an owner row fails inside the function. Any error is a denial.
 */
async function hasFeatureCapability(nonprofitId: string, requiredCap: string): Promise<boolean> {
  try {
    const { data, error } = await api.rpc('user_has_capability', {
      target_nonprofit_id: nonprofitId,
      required_cap: requiredCap,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

/**
 * The caller's own role in this workspace. `status = 'active'` is required here
 * too: `user_has_capability` grants an org-wide bypass to owner/admin roles, so
 * without this filter a deactivated owner would clear the capability half and
 * then be measured on a role they no longer hold.
 */
async function loadActiveMemberRole(nonprofitId: string): Promise<string | null> {
  try {
    const { data: authData } = await api.supabase.auth.getUser();
    const profileId = authData?.user?.id;
    if (!profileId) return null;
    const { data, error } = await api.supabase
      .from('nonprofit_team')
      .select('role')
      .eq('nonprofit_id', nonprofitId)
      .eq('profile_id', profileId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return typeof data.role === 'string' && data.role ? data.role : null;
  } catch {
    return null;
  }
}

/** The tier ladder is evaluated by Postgres, never mirrored in the bundle. */
async function resolveRoleTier(role: string): Promise<number | null> {
  try {
    const { data, error } = await api.rpc('nonprofit_team_role_tier', { input_role: role });
    if (error || typeof data !== 'number') return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Decide whether the current caller may run `actionName` in this workspace.
 *
 * Deny by default: a gated action with no mapped capability, a missing
 * workspace, an unauthenticated caller, an inactive membership, a failed RPC,
 * or an unknown role all refuse.
 *
 * Both inputs are produced by Postgres under the caller's own JWT:
 * `user_has_capability` resolves `auth.uid()` server side, and the role comes
 * from an RLS-scoped `nonprofit_team` row filtered to `status = 'active'`, with
 * the tier computed by `public.nonprofit_team_role_tier`. A caller cannot make
 * either return something they do not hold. The comparison itself runs in the
 * client bundle, so this is the product's refusal rather than the last line of
 * defence: the destination table's own RLS policies remain the boundary that a
 * caller bypassing this bundle would hit.
 */
export async function checkActionCapability(
  actionName: string,
  nonprofitId: string,
): Promise<CapabilityDecision> {
  if (!isCapabilityGatedAction(actionName)) return ALLOWED;

  const requirement = resolveActionCapability(actionName);
  if (!requirement) {
    return deny(
      'unmapped_action',
      `"${actionName}" is not mapped to a permission yet, so I cannot run it. An owner or admin needs to map it before it can be used.`,
    );
  }
  if (!nonprofitId) {
    return deny('no_workspace', 'I need an active workspace before I can make that change.');
  }

  const [hasCapability, role] = await Promise.all([
    hasFeatureCapability(nonprofitId, requirement.featureCapability),
    loadActiveMemberRole(nonprofitId),
  ]);

  if (!role) {
    return deny(
      'not_an_active_member',
      'I could not confirm an active membership for you in this workspace, so I did not make that change.',
    );
  }
  if (!hasCapability) {
    return deny(
      'missing_capability',
      `Your role does not include **${requirement.capabilityKey}**, so I did not make that change. An owner or admin can grant \`${requirement.featureCapability}\` in Settings > Team, or approve it for you from the work queue.`,
    );
  }

  const tier = await resolveRoleTier(role);
  if (tier === null || tier > requirement.maxRoleTier) {
    return deny(
      'role_tier_too_low',
      `The **${role}** role is not senior enough to run **${requirement.capabilityKey}**, so I did not make that change. Ask an owner, admin, or executive director to run it or approve it for you.`,
    );
  }

  return ALLOWED;
}

export function buildWorkItemMessage(route: unknown, actionLabel: string): string {
  const r = route as ApprovalRouteMessageHint | null | undefined;
  if (r?.approver?.assignment?.profile_id || r?.approver?.position?.title) {
    return `${actionLabel}\n\nApproval route resolved and queued for review.`;
  }
  return `${actionLabel}\n\nNo approver was mapped yet, so the draft was saved in the work queue for leadership review.`;
}
