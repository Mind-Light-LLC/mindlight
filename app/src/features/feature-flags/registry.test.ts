import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FEATURE_FLAGS,
  FEATURE_FLAG_KEY_PATTERN,
  allFlagsOff,
  defaultFlagState,
  extractOrgFeatureFlagOverrides,
  getFeatureFlagDefinition,
  isFeatureFlagKey,
  resolveOrgFeatureFlags,
  type FeatureFlagDefinition,
} from './registry';
import { PHIL_THREAD_FEATURE_FLAGS } from './philThreadFlags';
import { RING_ZERO_NONPROFIT_IDS, ROLLOUT_RINGS, isRolloutRing } from './rolloutRings';

const EDGE_MIRROR = path.resolve(
  __dirname,
  '../../../supabase/functions/_shared/orgFeatureFlags/registry.ts',
);
const EDGE_RINGS_MIRROR = path.resolve(
  __dirname,
  '../../../supabase/functions/_shared/orgFeatureFlags/rolloutRings.ts',
);

interface ParsedEdgeEntry {
  key: string;
  defaultEnabled: boolean;
  redTier: boolean;
  rolloutRing: string;
  explicitOnly: boolean;
}

/** `{ key, defaultEnabled, redTier, rolloutRing, explicitOnly }` entries from the Edge mirror. */
function edgeEntries(): { entries: ParsedEdgeEntry[]; rawKeyCount: number } {
  const source = readFileSync(EDGE_MIRROR, 'utf8');
  const arrayBody = source.split('export const EDGE_FEATURE_FLAGS = [')[1]?.split('] as const')[0];
  if (!arrayBody) {
    throw new Error('Could not locate EDGE_FEATURE_FLAGS array literal in Edge registry mirror');
  }
  const rawKeyCount = [...arrayBody.matchAll(/\bkey:\s*'[^']+'/g)].length;
  const pattern =
    /key:\s*'([^']+)',\s*defaultEnabled:\s*(true|false),\s*redTier:\s*(true|false),\s*rolloutRing:\s*'([^']+)'(?:,\s*explicitOnly:\s*(true|false))?/g;
  const entries = [...arrayBody.matchAll(pattern)].map((match) => ({
    key: match[1],
    defaultEnabled: match[2] === 'true',
    redTier: match[3] === 'true',
    rolloutRing: match[4],
    explicitOnly: match[5] === 'true',
  }));
  return { entries, rawKeyCount };
}

function parseConstStringTuple(source: string, exportName: string): string[] {
  const escaped = exportName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const blockMatch = new RegExp(
    `export const ${escaped}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const`,
  ).exec(source);
  if (!blockMatch) {
    throw new Error(`Could not locate ${exportName} tuple in Edge rollout rings mirror`);
  }
  return [...blockMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

const PROMOTED_FOUR_ROOM_KEYS = [
  'cases.card_grid',
  'auditing.card_grid',
  'resident.verify',
  'wallet.pass',
] as const;

const STAGED_RING_ZERO_KEYS = [
  'rail.four_rooms',
  'verification.eligibility_grid',
  'financials.disbursements',
  'multi_stakeholder_orchestration_v1',
] as const;

const PROMOTED_WORKSPACE_CAPABILITY_KEYS = [
  'phil.liquid_glass_simple_bar',
  'org.record_model_v2',
  'phil.manage_page',
  'phil.actors_runtime',
  'phil.send_to_user_gate',
  'phil.monitors_v1',
  'phil.dreaming_currents',
  'phil.live_voice',
  'forms.phone_questionnaire',
  'agent_tasks',
  'programs.photo_observation_capture',
  'campaigns.adaptive_blueprint',
  'phil.inline_browser_chat_ui',
  'api.developer_portal',
] as const;

/** Phil chat thread flags that show money or people, so each flip is Dishant's call. */
const PHIL_THREAD_RED_TIER_KEYS = [
  'phil.action_receipts',
  'phil.activity_digest',
  'phil.teammate_activity',
  'phil.review_checks',
  'phil.widget_create',
  'phil.workspace_preview',
  'phil.human_only_handoff',
] as const;

/** Consent and ring_0-staged flags stay off by default in customer (`ring_2`) resolution. */
const OPT_IN_KEYS: ReadonlySet<string> = new Set([
  'phil.training_consent',
  ...STAGED_RING_ZERO_KEYS,
]);

describe('feature flag registry', () => {
  it('has unique keys in the shape the database check accepts', () => {
    const keys = FEATURE_FLAGS.map((flag) => flag.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(FEATURE_FLAG_KEY_PATTERN);
      expect(key.length).toBeLessThanOrEqual(64);
    }
  });

  it('defaults rollout flags on, keeps the 2 opt-in/canary flags off, assigns valid rollout rings, and fills every field', () => {
    for (const entry of FEATURE_FLAGS) {
      const flag: FeatureFlagDefinition = entry;
      const expectedDefault = !OPT_IN_KEYS.has(flag.key);
      expect(flag.defaultEnabled).toBe(expectedDefault);
      expect(isRolloutRing(flag.rolloutRing)).toBe(true);
      if (flag.defaultEnabled) {
        expect(flag.rolloutRing).toBe('ring_2');
        expect(flag.explicitOnly).toBeUndefined();
      } else if (flag.key === 'phil.training_consent' || flag.key === 'rail.four_rooms') {
        expect(flag.rolloutRing).toBe('ring_0');
        expect(flag.explicitOnly).toBe(true);
      } else {
        expect(flag.rolloutRing).toBe('ring_0');
        expect(flag.explicitOnly).toBeUndefined();
      }
      expect(flag.description.trim().length).toBeGreaterThan(0);
      expect(flag.addedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(flag.removeBy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(flag.removeBy > flag.addedOn).toBe(true);
      if (flag.redTier) expect(flag.redTierReason?.trim().length ?? 0).toBeGreaterThan(0);
    }
  });

  it('is mirrored in lockstep (key, defaultEnabled, redTier, rolloutRing, explicitOnly, and ring constants) by Edge', () => {
    const { entries, rawKeyCount } = edgeEntries();
    expect(rawKeyCount).toBe(FEATURE_FLAGS.length);
    expect(entries).toEqual(
      FEATURE_FLAGS.map((entry) => {
        const flag: FeatureFlagDefinition = entry;
        return {
          key: flag.key,
          defaultEnabled: flag.defaultEnabled,
          redTier: flag.redTier,
          rolloutRing: flag.rolloutRing,
          explicitOnly: flag.explicitOnly === true,
        };
      }),
    );

    const edgeRingsSource = readFileSync(EDGE_RINGS_MIRROR, 'utf8');
    expect(parseConstStringTuple(edgeRingsSource, 'EDGE_ROLLOUT_RINGS')).toEqual([
      ...ROLLOUT_RINGS,
    ]);
    expect(parseConstStringTuple(edgeRingsSource, 'EDGE_RING_ZERO_NONPROFIT_IDS')).toEqual([
      ...RING_ZERO_NONPROFIT_IDS,
    ]);
  });

  it('knows its own keys and refuses others', () => {
    expect(isFeatureFlagKey('tasks.task_bank')).toBe(true);
    expect(isFeatureFlagKey('phil.training_consent')).toBe(true);
    expect(isFeatureFlagKey('multi_stakeholder_orchestration_v1')).toBe(true);
    expect(isFeatureFlagKey('programs.photo_observation_capture')).toBe(true);
    expect(isFeatureFlagKey('campaigns.adaptive_blueprint')).toBe(true);
    expect(isFeatureFlagKey('phil.inline_browser_chat_ui')).toBe(true);
    expect(isFeatureFlagKey('tasks.unknown')).toBe(false);
    expect(getFeatureFlagDefinition('billing.plan_tiers').redTier).toBe(true);
    expect(getFeatureFlagDefinition('billing.plan_tiers').defaultEnabled).toBe(true);
    expect(getFeatureFlagDefinition('billing.plan_tiers').rolloutRing).toBe('ring_2');
    const consentDef = getFeatureFlagDefinition('phil.training_consent');
    expect(consentDef.defaultEnabled).toBe(false);
    expect(consentDef.redTier).toBe(true);
    expect(consentDef.rolloutRing).toBe('ring_0');
    expect(consentDef.explicitOnly).toBe(true);
    expect(allFlagsOff()['phil.training_consent']).toBe(false);
    expect(defaultFlagState()['phil.training_consent']).toBe(false);
    expect(defaultFlagState()['tasks.task_bank']).toBe(true);
  });
});

describe('resolveOrgFeatureFlags', () => {
  it('resolves rollout flags on and phil.training_consent off when an org has no rows', () => {
    expect(resolveOrgFeatureFlags([])).toEqual(defaultFlagState());
    expect(resolveOrgFeatureFlags(null)).toEqual(defaultFlagState());
    expect(Object.values(allFlagsOff()).every((on) => on === false)).toBe(true);
    expect(resolveOrgFeatureFlags([])['phil.training_consent']).toBe(false);
    expect(resolveOrgFeatureFlags([])['rail.four_rooms']).toBe(false);
    expect(resolveOrgFeatureFlags([])['phil_gemma4_v8_multilora']).toBe(true);
    expect(resolveOrgFeatureFlags([])['tasks.task_bank']).toBe(true);
    expect(resolveOrgFeatureFlags([])['cards.build_with_phil']).toBe(true);
    expect(resolveOrgFeatureFlags([])['workspace.genesis']).toBe(true);
    expect(resolveOrgFeatureFlags([])['workspace.store']).toBe(true);
  });

  it('ignores malformed or unknown rows and requires boolean true for opt-in consent', () => {
    const state = resolveOrgFeatureFlags([
      { flag_key: 'phil.training_consent', enabled: 'true' },
      { flag_key: 'tasks.task_bank', enabled: 'false' },
      { flag_key: 'retired.flag', enabled: true },
      { flag_key: 42, enabled: true },
    ]);
    expect(state['phil.training_consent']).toBe(false);
    expect(state['tasks.task_bank']).toBe(true);
    expect(
      resolveOrgFeatureFlags([{ flag_key: 'phil.training_consent', enabled: true }])[
        'phil.training_consent'
      ],
    ).toBe(true);
    expect(Object.keys(state).sort()).toEqual(FEATURE_FLAGS.map((flag) => flag.key).sort());
  });

  it('promotes GA four-room flags to ring_2 with kill switches while staging aid-rail and rail.four_rooms flags at ring_0', () => {
    const empty = resolveOrgFeatureFlags([]);
    for (const key of PROMOTED_FOUR_ROOM_KEYS) {
      expect(isFeatureFlagKey(key)).toBe(true);
      expect(getFeatureFlagDefinition(key).redTier).toBe(true);
      expect(empty[key]).toBe(true);
      expect(resolveOrgFeatureFlags([{ flag_key: key, enabled: false }])[key]).toBe(false);
      expect(resolveOrgFeatureFlags([{ flag_key: key, enabled: 'false' }])[key]).toBe(true);
    }
    for (const stagedKey of STAGED_RING_ZERO_KEYS) {
      expect(isFeatureFlagKey(stagedKey)).toBe(true);
      expect(getFeatureFlagDefinition(stagedKey).redTier).toBe(true);
      expect(getFeatureFlagDefinition(stagedKey).rolloutRing).toBe('ring_0');
      expect(empty[stagedKey]).toBe(false);
      expect(resolveOrgFeatureFlags([{ flag_key: stagedKey, enabled: 'true' }])[stagedKey]).toBe(
        false,
      );
      expect(resolveOrgFeatureFlags([{ flag_key: stagedKey, enabled: true }])[stagedKey]).toBe(
        true,
      );
    }
    expect(empty['verification.card_grid']).toBe(true);
  });

  it('honors an explicit enabled = false row as a per-org kill switch', () => {
    const state = resolveOrgFeatureFlags([
      { flag_key: 'tasks.task_bank', enabled: false },
      { flag_key: 'cards.build_with_phil', enabled: false },
    ]);
    expect(state['tasks.task_bank']).toBe(false);
    expect(state['cards.build_with_phil']).toBe(false);
    expect(state['billing.plan_tiers']).toBe(true);
    expect(state['phil.training_consent']).toBe(false);
  });

  it('registers workspace capability keys and phil_gemma4_v8_multilora default-on at ring_2 and extracts explicit row overrides', () => {
    const empty = resolveOrgFeatureFlags([]);
    for (const key of PROMOTED_WORKSPACE_CAPABILITY_KEYS) {
      expect(isFeatureFlagKey(key)).toBe(true);
      expect(empty[key]).toBe(true);
      expect(resolveOrgFeatureFlags([{ flag_key: key, enabled: false }])[key]).toBe(false);
    }
    expect(empty['phil_gemma4_v8_multilora']).toBe(true);
    expect(
      resolveOrgFeatureFlags([{ flag_key: 'phil_gemma4_v8_multilora', enabled: false }])[
        'phil_gemma4_v8_multilora'
      ],
    ).toBe(false);

    const overrides = extractOrgFeatureFlagOverrides([
      { flag_key: 'phil.actors_runtime', enabled: true },
      { flag_key: 'phil.manage_page', enabled: false },
      { flag_key: 'org.record_model_v2', enabled: 'yes' },
      { flag_key: 'unknown.flag', enabled: true },
    ]);
    expect(overrides).toEqual({
      'phil.actors_runtime': true,
      'phil.manage_page': false,
    });
    expect(overrides['org.record_model_v2']).toBeUndefined();
  });
});

describe('Phil chat thread flags', () => {
  it('registers all nine dotted keys on at ring_2, red tier where they show money or people, with kill switch', () => {
    expect(PHIL_THREAD_FEATURE_FLAGS.map((flag) => flag.key)).toEqual([
      'phil.reply_footer',
      'phil.ask_first_v2',
      'phil.action_receipts',
      'phil.activity_digest',
      'phil.teammate_activity',
      'phil.review_checks',
      'phil.widget_create',
      'phil.workspace_preview',
      'phil.human_only_handoff',
    ]);
    const red: ReadonlySet<string> = new Set(PHIL_THREAD_RED_TIER_KEYS);
    const empty = resolveOrgFeatureFlags([]);
    for (const entry of PHIL_THREAD_FEATURE_FLAGS) {
      const flag: FeatureFlagDefinition = entry;
      expect(isFeatureFlagKey(flag.key)).toBe(true);
      expect(flag.defaultEnabled).toBe(true);
      expect(flag.rolloutRing).toBe('ring_2');
      expect(flag.explicitOnly).toBeUndefined();
      expect(flag.redTier).toBe(red.has(flag.key));
      expect(allFlagsOff()[entry.key]).toBe(false);
      expect(empty[entry.key]).toBe(true);
      expect(resolveOrgFeatureFlags([{ flag_key: entry.key, enabled: false }])[entry.key]).toBe(
        false,
      );
      expect(resolveOrgFeatureFlags([{ flag_key: entry.key, enabled: 'false' }])[entry.key]).toBe(
        true,
      );
    }
    expect(empty['agent_tasks']).toBe(true);
    expect(
      resolveOrgFeatureFlags([{ flag_key: 'agent_tasks', enabled: false }])['agent_tasks'],
    ).toBe(false);
  });
});
