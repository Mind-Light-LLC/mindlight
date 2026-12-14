/**
 * The per-organization feature flag registry: the one source of truth for which flags
 * exist (D-2026-10-06a, "deploy is not release"). See docs/engineering/FEATURE_FLAGS.md.
 *
 * A flag is a definition here plus, optionally, one row per organization in
 * `public.org_feature_flags`. Workspace rollout flags (`rolloutRing: 'ring_2'`) default ON
 * for active organizations while honoring an explicit `enabled = false` row as a per-org
 * kill switch; consent flags (`phil.training_consent`, `explicitOnly: true`) default OFF and
 * require an explicit `enabled = true` row in every ring. Dark workspace and four-room flags
 * (`rolloutRing: 'ring_0'`) stay OFF in customer resolution (`ring_2`) unless an explicit
 * `enabled = true` row exists, while ring-aware callers (`resolveOrgFeatureFlagsForRing`) can
 * evaluate progressive `ring_0 -> ring_1 -> ring_2` cohorts.
 * Missing organization context or a failed read resolves every flag OFF.
 *
 * The Edge runtime cannot import this file (separate runtime, no cross-app imports), so
 * `supabase/functions/_shared/orgFeatureFlags/registry.ts` mirrors the keys, defaults, tiers,
 * rollout rings, and `explicitOnly` flags. `registry.test.ts` fails when the two disagree.
 *
 * Flags are temporary. Every entry names the date it should be gone by; removal is the
 * last step of the rollout, not an afterthought.
 */

import { API_FEATURE_FLAGS } from './apiFlags';
import { FOUR_ROOM_FEATURE_FLAGS, WORKSPACE_DARK_FEATURE_FLAGS } from './darkFlags';
import type { RolloutRing } from './rolloutRings';

/** Who owns a flag: the repo-contract owner of the slice it hides. */
export type FeatureFlagOwner = 'product-web' | 'platform-data' | 'phil-platform' | 'platform';

export interface FeatureFlagDefinition {
  /** Lowercase, dot-namespaced. Must match the database check on `flag_key`. */
  readonly key: string;
  readonly owner: FeatureFlagOwner;
  /** What turning it on shows an organization, in one sentence. */
  readonly description: string;
  /** Default state for a resolved customer organization (`ring_2`) when no override row exists. */
  readonly defaultEnabled: boolean;
  /** Highest progressive rollout ring (`ring_0` | `ring_1` | `ring_2`) reached without an override. */
  readonly rolloutRing: RolloutRing;
  /**
   * True for consent-gated flags (such as `phil.training_consent`) that must NEVER auto-enable
   * from a rollout ring without an explicit `enabled = true` row in `public.org_feature_flags`.
   */
  readonly explicitOnly?: boolean;
  /**
   * True when turning the flag on for a customer organization touches money, grants,
   * publication, sensitive data, billing, pricing or plan limits. Dishant decides those
   * flips (D-2026-10-06a). The database does not enforce this; it is a human control.
   */
  readonly redTier: boolean;
  /** Why it is red tier, when it is. */
  readonly redTierReason?: string;
  /** ISO date the flag was registered. */
  readonly addedOn: string;
  /** ISO date by which the flag should be fully rolled out and removed. */
  readonly removeBy: string;
}

export const FEATURE_FLAGS = [
  {
    key: 'tasks.task_bank',
    owner: 'product-web',
    description:
      'The task bank: browse task templates and install one into the organization (TASK-BANK-001).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'An organization can list its templates to other organizations, which is publication.',
    addedOn: '2026-10-06',
    removeBy: '2027-01-31',
  },
  {
    key: 'billing.plan_tiers',
    owner: 'platform',
    description: 'Pricing tiers and plan limits shown and enforced in the workspace.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'Billing, pricing and plan limits are red tier.',
    addedOn: '2026-10-06',
    removeBy: '2027-01-31',
  },
  {
    key: 'widgets',
    owner: 'product-web',
    description:
      'Your widgets: the grid of tools, tasks and kits below the Finances, Donors and Programs headline (WIDGET-GRID-01).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Tasks run from the grid count against the plan allowance, which is a plan limit.',
    addedOn: '2026-10-08',
    removeBy: '2027-01-31',
  },
  {
    key: 'phil.training_consent',
    owner: 'phil-platform',
    description:
      'Organization consent to capture approval and edit traces on Phil drafts for future model groundwork (PHIL-V1-6-CONSENT-TRACES).',
    defaultEnabled: false,
    rolloutRing: 'ring_0',
    explicitOnly: true,
    redTier: true,
    redTierReason:
      'Capturing draft approval and edit traces records organization content and requires explicit consent.',
    addedOn: '2026-10-13',
    removeBy: '2027-01-31',
  },
  {
    key: 'finances.card_grid',
    owner: 'product-web',
    description: 'Shows Finances as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'The cards show money, and no card is gated by role yet.',
    addedOn: '2026-11-09',
    removeBy: '2027-01-31',
  },
  {
    key: 'grants.card_grid',
    owner: 'product-web',
    description: 'Shows Grants as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'The cards show grants, and no card is gated by role yet.',
    addedOn: '2026-11-09',
    removeBy: '2027-01-31',
  },
  {
    key: 'donors.card_grid',
    owner: 'product-web',
    description: 'Shows Donors as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show donor names, gifts and notes, which are sensitive, and no card is gated by role yet.',
    addedOn: '2026-11-09',
    removeBy: '2027-01-31',
  },
  {
    key: 'programs.card_grid',
    owner: 'product-web',
    description: 'Shows Programs as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show enrollment and program budgets, and no card is gated by role yet.',
    addedOn: '2026-11-09',
    removeBy: '2027-01-31',
  },
  {
    key: 'home.card_grid',
    owner: 'product-web',
    description: 'Shows Home as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards gather money, grants, donors and programs, and no card is gated by role yet.',
    addedOn: '2026-11-09',
    removeBy: '2027-01-31',
  },
  {
    key: 'cards.build_with_phil',
    owner: 'product-web',
    description:
      'Build with Phil on workspace card pages: custom chart and figure cards, team view scopes, and verified template sharing.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Custom cards visualize grants, donor totals, and financial funds, and leaders of verified organizations can list stateless templates.',
    addedOn: '2026-11-14',
    removeBy: '2027-02-28',
  },
  {
    key: 'memory.card_grid',
    owner: 'product-web',
    description:
      'Shows Memory as one page of cards, each saying when a fact was true and where it came from, instead of the five-tab Memory and files window.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show the EIN, annual revenue and expenses, and the board and staff roster, and no card is gated by role yet.',
    addedOn: '2026-11-16',
    removeBy: '2027-02-28',
  },
  {
    key: 'events.card_grid',
    owner: 'product-web',
    description: 'Shows Events as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show guest names, RSVPs and ticket income, and no card is gated by role yet.',
    addedOn: '2026-11-16',
    removeBy: '2027-02-28',
  },
  {
    key: 'campaigns.card_grid',
    owner: 'product-web',
    description: 'Shows Campaigns as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show donor names, pledges and campaign totals, and no card is gated by role yet.',
    addedOn: '2026-11-16',
    removeBy: '2027-02-28',
  },
  {
    key: 'team.card_grid',
    owner: 'product-web',
    description: 'Shows Team as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show the roster, who approves what, and work waiting for approval, and no card is gated by role yet.',
    addedOn: '2026-11-16',
    removeBy: '2027-02-28',
  },
  {
    key: 'verification.card_grid',
    owner: 'product-web',
    description: 'Shows Compliance as one page of cards instead of tabs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      "The cards show the organization's compliance posture and the facts on its record. The tab is already admin only.",
    addedOn: '2026-11-16',
    removeBy: '2027-02-28',
  },
  ...FOUR_ROOM_FEATURE_FLAGS,
  ...WORKSPACE_DARK_FEATURE_FLAGS,
  ...API_FEATURE_FLAGS,
] as const satisfies readonly FeatureFlagDefinition[];

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[number]['key'];

/** The shape the database enforces on `org_feature_flags.flag_key`. */
export const FEATURE_FLAG_KEY_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;

const KEYS: ReadonlySet<string> = new Set(FEATURE_FLAGS.map((flag) => flag.key));

export function isFeatureFlagKey(value: string): value is FeatureFlagKey {
  return KEYS.has(value);
}

export function getFeatureFlagDefinition(key: FeatureFlagKey): FeatureFlagDefinition {
  const found = FEATURE_FLAGS.find((flag) => flag.key === key);
  if (!found) throw new Error(`Unregistered feature flag: ${key}`);
  return found;
}

/** Every registered flag, resolved. */
export type OrgFeatureFlagState = Readonly<Record<FeatureFlagKey, boolean>>;

/** Explicit per-organization boolean overrides present in `public.org_feature_flags`. */
export type OrgFeatureFlagOverrides = Readonly<Partial<Record<FeatureFlagKey, boolean>>>;

/** Every registered flag off. What a viewer sees with no org or a failed read. */
export function allFlagsOff(): OrgFeatureFlagState {
  const state = {} as Record<FeatureFlagKey, boolean>;
  for (const flag of FEATURE_FLAGS) state[flag.key] = false;
  return state;
}

/** Default flag state for a resolved organization before per-org overrides are applied. */
export function defaultFlagState(): OrgFeatureFlagState {
  const state = {} as Record<FeatureFlagKey, boolean>;
  for (const flag of FEATURE_FLAGS) state[flag.key] = flag.defaultEnabled;
  return state;
}

/** Extract explicit boolean row overrides for registered keys; ignores unknown or malformed rows. */
export function extractOrgFeatureFlagOverrides(
  rows: ReadonlyArray<{ flag_key: unknown; enabled: unknown }> | null | undefined,
): OrgFeatureFlagOverrides {
  const overrides: Partial<Record<FeatureFlagKey, boolean>> = {};
  for (const row of rows ?? []) {
    if (
      typeof row.flag_key === 'string' &&
      isFeatureFlagKey(row.flag_key) &&
      typeof row.enabled === 'boolean'
    ) {
      overrides[row.flag_key] = row.enabled;
    }
  }
  return overrides;
}

/**
 * Resolve stored rows into a state for every registered flag. Starts from each flag's
 * `defaultEnabled` value and applies boolean overrides (`enabled: true` or `enabled: false`)
 * for registered keys. Unknown keys and malformed non-boolean rows are ignored.
 */
export function resolveOrgFeatureFlags(
  rows: ReadonlyArray<{ flag_key: unknown; enabled: unknown }> | null | undefined,
): OrgFeatureFlagState {
  return {
    ...defaultFlagState(),
    ...extractOrgFeatureFlagOverrides(rows),
  };
}
