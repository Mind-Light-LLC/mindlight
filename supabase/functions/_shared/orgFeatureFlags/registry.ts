import type { EdgeRolloutRing } from './rolloutRings.ts';

/**
 * Edge mirror of the feature flag registry (D-2026-10-06a).
 *
 * The source of truth is src/features/feature-flags/registry.ts. Edge cannot import it
 * (separate runtime, no cross-app imports), so the keys, defaults, tiers, rollout rings,
 * and `explicitOnly` markers are duplicated here on purpose, and
 * src/features/feature-flags/registry.test.ts fails when this list drifts. Keep each entry
 * on the `key: '...', defaultEnabled: ..., redTier: ..., rolloutRing: '...'` shape that
 * test reads.
 */

export interface EdgeFeatureFlagDefinition {
  readonly key: string;
  readonly defaultEnabled: boolean;
  readonly redTier: boolean;
  readonly rolloutRing: EdgeRolloutRing;
  readonly explicitOnly?: boolean;
}

export const EDGE_FEATURE_FLAGS = [
  { key: 'tasks.task_bank', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'billing.plan_tiers', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'widgets', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  {
    key: 'phil.training_consent',
    defaultEnabled: false,
    redTier: true,
    rolloutRing: 'ring_0',
    explicitOnly: true,
  },
  { key: 'finances.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'grants.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'donors.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'programs.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'home.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'cards.build_with_phil', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'memory.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'events.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'campaigns.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'team.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'verification.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'cases.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  {
    key: 'verification.eligibility_grid',
    defaultEnabled: false,
    redTier: true,
    rolloutRing: 'ring_0',
  },
  { key: 'auditing.card_grid', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'financials.disbursements', defaultEnabled: false, redTier: true, rolloutRing: 'ring_0' },
  {
    key: 'rail.four_rooms',
    defaultEnabled: false,
    redTier: true,
    rolloutRing: 'ring_0',
    explicitOnly: true,
  },
  { key: 'resident.verify', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'wallet.pass', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  {
    key: 'phil.liquid_glass_simple_bar',
    defaultEnabled: true,
    redTier: false,
    rolloutRing: 'ring_2',
  },
  { key: 'org.record_model_v2', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.manage_page', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.actors_runtime', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.send_to_user_gate', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.monitors_v1', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.dreaming_currents', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  {
    key: 'phil.live_voice',
    defaultEnabled: true,
    redTier: false,
    rolloutRing: 'ring_2',
  },
  { key: 'workspace.genesis', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'workspace.store', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  {
    key: 'forms.phone_questionnaire',
    defaultEnabled: true,
    redTier: true,
    rolloutRing: 'ring_2',
  },
  {
    key: 'phil_gemma4_v8_multilora',
    defaultEnabled: true,
    redTier: true,
    rolloutRing: 'ring_2',
  },
  { key: 'agent_tasks', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  {
    key: 'multi_stakeholder_orchestration_v1',
    defaultEnabled: false,
    redTier: true,
    rolloutRing: 'ring_0',
  },
  {
    key: 'programs.photo_observation_capture',
    defaultEnabled: true,
    redTier: true,
    rolloutRing: 'ring_2',
  },
  {
    key: 'campaigns.adaptive_blueprint',
    defaultEnabled: true,
    redTier: false,
    rolloutRing: 'ring_2',
  },
  {
    key: 'phil.inline_browser_chat_ui',
    defaultEnabled: true,
    redTier: false,
    rolloutRing: 'ring_2',
  },
  { key: 'phil.reply_footer', defaultEnabled: true, redTier: false, rolloutRing: 'ring_2' },
  { key: 'phil.ask_first_v2', defaultEnabled: true, redTier: false, rolloutRing: 'ring_2' },
  { key: 'phil.action_receipts', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.activity_digest', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.teammate_activity', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.review_checks', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.widget_create', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.workspace_preview', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'phil.human_only_handoff', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
  { key: 'api.developer_portal', defaultEnabled: true, redTier: true, rolloutRing: 'ring_2' },
] as const satisfies readonly EdgeFeatureFlagDefinition[];

export type EdgeFeatureFlagKey = (typeof EDGE_FEATURE_FLAGS)[number]['key'];

export type EdgeOrgFeatureFlagState = Readonly<Record<EdgeFeatureFlagKey, boolean>>;

export type EdgeOrgFeatureFlagOverrides = Readonly<Partial<Record<EdgeFeatureFlagKey, boolean>>>;

const KEYS: ReadonlySet<string> = new Set(EDGE_FEATURE_FLAGS.map((flag) => flag.key));

export function isEdgeFeatureFlagKey(value: string): value is EdgeFeatureFlagKey {
  return KEYS.has(value);
}

export function allEdgeFlagsOff(): EdgeOrgFeatureFlagState {
  const state = {} as Record<EdgeFeatureFlagKey, boolean>;
  for (const flag of EDGE_FEATURE_FLAGS) state[flag.key] = false;
  return state;
}

export function defaultEdgeFlagState(): EdgeOrgFeatureFlagState {
  const state = {} as Record<EdgeFeatureFlagKey, boolean>;
  for (const flag of EDGE_FEATURE_FLAGS) state[flag.key] = flag.defaultEnabled;
  return state;
}

export function extractEdgeOrgFeatureFlagOverrides(
  rows: ReadonlyArray<{ flag_key: unknown; enabled: unknown }> | null | undefined,
): EdgeOrgFeatureFlagOverrides {
  const overrides: Partial<Record<EdgeFeatureFlagKey, boolean>> = {};
  for (const row of rows ?? []) {
    if (
      typeof row.flag_key === 'string' &&
      isEdgeFeatureFlagKey(row.flag_key) &&
      typeof row.enabled === 'boolean'
    ) {
      overrides[row.flag_key] = row.enabled;
    }
  }
  return overrides;
}

/** Same rule as the web: starts from `defaultEnabled` and applies boolean overrides for registered keys. */
export function resolveEdgeOrgFeatureFlags(
  rows: ReadonlyArray<{ flag_key: unknown; enabled: unknown }> | null | undefined,
): EdgeOrgFeatureFlagState {
  return {
    ...defaultEdgeFlagState(),
    ...extractEdgeOrgFeatureFlagOverrides(rows),
  };
}
