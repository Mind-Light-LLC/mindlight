/**
 * Phil action autonomy: a per-workspace setting for how far Phil may act without
 * a human approval step.
 *
 * Safety invariant: high-risk actions (donor PII, grant submissions, anything
 * financial) ALWAYS require approval, at every level, and any write action that
 * is not explicitly classified low/medium is treated as high-risk. The most
 * permissive level can never auto-fire a money/PII/destructive action.
 *
 * The execute path consults the server write gate (`authorize_write`), which
 * classifies from `PHIL_FEATURE_ACCESS`. This client map must stay in agreement
 * with that manifest (the autonomy-agreement ratchet). Labels here are for UI
 * copy. Nothing here reads tier, payment, or partnership signals.
 *
 * Durable per-workspace storage lives in `nonprofits.team_settings.philAutonomyLevel`
 * (see `philAutonomyStore.ts`).
 */

export type PhilAutonomyLevel = 'ask' | 'safe' | 'full';

export const PHIL_AUTONOMY_LEVELS: readonly PhilAutonomyLevel[] = ['ask', 'safe', 'full'];

export const PHIL_AUTONOMY_LABELS: Record<PhilAutonomyLevel, string> = {
  ask: 'Ask me first',
  safe: 'Auto-run safe actions',
  full: 'Full autonomy',
};

export const PHIL_AUTONOMY_DESCRIPTIONS: Record<PhilAutonomyLevel, string> = {
  ask: 'Phil drafts every change and waits for your approval.',
  safe: 'No write auto-runs at this level yet. Phil still drafts every change for you.',
  full: 'Phil runs most changes on its own. Money, donor, and grant actions always wait for your approval.',
};

/** Risk tier of a write action. High is always approval-gated, at every level. */
type AutonomyRiskTier = 'high' | 'medium' | 'low';

/**
 * Auto-run from 'safe' up. Empty after Group B/C (2026-08-24): the four that
 * lived here are `approve` on the server, so they auto-run at `full` only.
 * A future genuinely-auto action can land here. The empty literal stays so
 * the agreement parser still finds the constant.
 */
const LOW_RISK_ACTIONS = new Set<string>([]);

/** Workspace-content and access-granting writes: auto-run only at 'full'. */
const MEDIUM_RISK_ACTIONS = new Set<string>([
  'grant-save-to-workspace',
  'campaign-create',
  'team-invite',
  'event-create',
  'program-create',
  'volunteer-opportunity-create',
  'member-task-assign',
]);

/**
 * Everything else that reaches the gate (donor PII via `donor-add`, grant
 * submissions via `grant-create`, every financial `sid-*` write, and any
 * not-yet-classified write) is high-risk and ALWAYS requires approval.
 */
function riskTier(actionName: string): AutonomyRiskTier {
  if (LOW_RISK_ACTIONS.has(actionName)) return 'low';
  if (MEDIUM_RISK_ACTIONS.has(actionName)) return 'medium';
  return 'high';
}

/**
 * Whether a write action must still be drafted for human approval under `level`.
 * High-risk actions always return true. Only actions in `WRITE_ACTIONS` reach
 * this gate (the caller checks that first); an unknown action is high-risk.
 */
export function autonomyRequiresApproval(actionName: string, level: PhilAutonomyLevel): boolean {
  const tier = riskTier(actionName);
  if (tier === 'high') return true;
  if (level === 'ask') return true;
  if (level === 'safe') return tier !== 'low';
  // level === 'full': low + medium auto-execute (high already returned true).
  return false;
}
