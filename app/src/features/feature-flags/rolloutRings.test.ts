import { describe, expect, it } from 'vitest';
import {
  FEATURE_FLAGS,
  RING_ZERO_NONPROFIT_IDS,
  ROLLOUT_RINGS,
  allFlagsOff,
  classifyOrgRolloutRing,
  defaultFlagState,
  defaultFlagStateForRing,
  isRingIncludedInRollout,
  isRolloutRing,
  resolveOrgFeatureFlags,
  resolveOrgFeatureFlagsForRing,
  type FeatureFlagDefinition,
  type RolloutRing,
} from './index';

describe('rolloutRings helpers', () => {
  it('validates rollout ring identifiers strictly', () => {
    expect(ROLLOUT_RINGS).toEqual(['ring_0', 'ring_1', 'ring_2']);
    for (const ring of ROLLOUT_RINGS) {
      expect(isRolloutRing(ring)).toBe(true);
    }
    for (const invalid of ['', 'ring_3', 'RING_0', null, undefined, 0, {}, []]) {
      expect(isRolloutRing(invalid)).toBe(false);
    }
  });

  it('orders progressive rollout inclusion as ring_0 <= ring_1 <= ring_2', () => {
    // A flag at ring_0 is active in ring_0 only.
    expect(isRingIncludedInRollout('ring_0', 'ring_0')).toBe(true);
    expect(isRingIncludedInRollout('ring_1', 'ring_0')).toBe(false);
    expect(isRingIncludedInRollout('ring_2', 'ring_0')).toBe(false);

    // A flag at ring_1 is active in ring_0 and ring_1, not ring_2.
    expect(isRingIncludedInRollout('ring_0', 'ring_1')).toBe(true);
    expect(isRingIncludedInRollout('ring_1', 'ring_1')).toBe(true);
    expect(isRingIncludedInRollout('ring_2', 'ring_1')).toBe(false);

    // A flag at ring_2 is active in all three rings.
    expect(isRingIncludedInRollout('ring_0', 'ring_2')).toBe(true);
    expect(isRingIncludedInRollout('ring_1', 'ring_2')).toBe(true);
    expect(isRingIncludedInRollout('ring_2', 'ring_2')).toBe(true);
  });

  it('classifies sandbox/dogfood, canary override, customer default, and unresolved org IDs', () => {
    expect(RING_ZERO_NONPROFIT_IDS).toEqual(['mind-light-test-nonprofit', 'horizons-nonprofit']);

    for (const unresolved of [
      null,
      undefined,
      '',
      '   ',
      'unclaimed-user-dashboard',
      '  unclaimed-user-dashboard ',
    ]) {
      expect(classifyOrgRolloutRing(unresolved)).toBeNull();
    }

    expect(classifyOrgRolloutRing('mind-light-test-nonprofit')).toBe('ring_0');
    expect(classifyOrgRolloutRing('  horizons-nonprofit  ')).toBe('ring_0');
    expect(classifyOrgRolloutRing('narika-fremont')).toBe('ring_2');
    expect(classifyOrgRolloutRing('customer-org-123')).toBe('ring_2');

    const overrides: Readonly<Record<string, RolloutRing>> = {
      'design-partner-canary': 'ring_1',
      'mind-light-test-nonprofit': 'ring_2',
    };
    expect(classifyOrgRolloutRing('design-partner-canary', overrides)).toBe('ring_1');
    expect(classifyOrgRolloutRing('mind-light-test-nonprofit', overrides)).toBe('ring_2');
    expect(classifyOrgRolloutRing('customer-org-123', overrides)).toBe('ring_2');
    // Prototype keys on Object.prototype never masquerade as cohort overrides.
    expect(classifyOrgRolloutRing('toString', overrides)).toBe('ring_2');
    expect(classifyOrgRolloutRing('constructor', overrides)).toBe('ring_2');
  });

  it('resolves null ring to allFlagsOff even when override rows are supplied', () => {
    expect(defaultFlagStateForRing(null)).toEqual(allFlagsOff());
    expect(
      resolveOrgFeatureFlagsForRing(
        [
          { flag_key: 'tasks.task_bank', enabled: true },
          { flag_key: 'phil.training_consent', enabled: true },
        ],
        null,
      ),
    ).toEqual(allFlagsOff());
  });

  it('enables ring_0 dark flags in ring_0 while keeping explicitOnly consent flags off until explicit true', () => {
    const ringZeroDefaults = defaultFlagStateForRing('ring_0');
    expect(ringZeroDefaults['tasks.task_bank']).toBe(true);
    expect(ringZeroDefaults['phil.actors_runtime']).toBe(true);
    expect(ringZeroDefaults['cases.card_grid']).toBe(true);
    expect(ringZeroDefaults['api.developer_portal']).toBe(true);
    // Explicit-only flags NEVER auto-enable from ring_0 (including Mind Light test nonprofit).
    expect(ringZeroDefaults['phil.training_consent']).toBe(false);
    expect(ringZeroDefaults['phil.live_voice']).toBe(true);

    for (const flag of FEATURE_FLAGS) {
      const def: FeatureFlagDefinition = flag;
      expect(ringZeroDefaults[flag.key]).toBe(def.explicitOnly !== true);
    }

    // Malformed string 'true' still cannot turn on phil.training_consent in ring_0.
    expect(
      resolveOrgFeatureFlagsForRing(
        [{ flag_key: 'phil.training_consent', enabled: 'true' }],
        'ring_0',
      )['phil.training_consent'],
    ).toBe(false);

    // Explicit boolean true row enables phil.training_consent.
    expect(
      resolveOrgFeatureFlagsForRing(
        [{ flag_key: 'phil.training_consent', enabled: true }],
        'ring_0',
      )['phil.training_consent'],
    ).toBe(true);
  });

  it('honors explicit enabled = false kill switches in every ring, including ring_0 and ring_1', () => {
    const rows = [
      { flag_key: 'phil.actors_runtime', enabled: false },
      { flag_key: 'tasks.task_bank', enabled: false },
      { flag_key: 'api.developer_portal', enabled: true },
    ];

    const ring0 = resolveOrgFeatureFlagsForRing(rows, 'ring_0');
    expect(ring0['phil.actors_runtime']).toBe(false);
    expect(ring0['tasks.task_bank']).toBe(false);
    expect(ring0['phil.monitors_v1']).toBe(true);
    expect(ring0['rail.four_rooms']).toBe(false);
    expect(ring0['multi_stakeholder_orchestration_v1']).toBe(true);
    expect(ring0['financials.disbursements']).toBe(true);
    expect(ring0['verification.eligibility_grid']).toBe(true);
    expect(ring0['phil_gemma4_v8_multilora']).toBe(true);

    const ring1 = resolveOrgFeatureFlagsForRing(rows, 'ring_1');
    expect(ring1['phil.actors_runtime']).toBe(false);
    expect(ring1['tasks.task_bank']).toBe(false);
    expect(ring1['api.developer_portal']).toBe(true);
    expect(ring1['phil.monitors_v1']).toBe(true);
    expect(ring1['rail.four_rooms']).toBe(false);
    expect(ring1['multi_stakeholder_orchestration_v1']).toBe(false);
    expect(ring1['financials.disbursements']).toBe(false);
    expect(ring1['verification.eligibility_grid']).toBe(false);
    expect(ring1['phil_gemma4_v8_multilora']).toBe(true);
    expect(ring1['billing.plan_tiers']).toBe(true);
    expect(
      resolveOrgFeatureFlagsForRing(
        [{ flag_key: 'phil_gemma4_v8_multilora', enabled: false }],
        'ring_1',
      )['phil_gemma4_v8_multilora'],
    ).toBe(false);
  });

  it('produces the exact same state in ring_2 as defaultFlagState and resolveOrgFeatureFlags', () => {
    expect(defaultFlagStateForRing('ring_2')).toEqual(defaultFlagState());

    const rowScenarios = [
      null,
      undefined,
      [],
      [
        { flag_key: 'tasks.task_bank', enabled: false },
        { flag_key: 'phil.actors_runtime', enabled: true },
        { flag_key: 'phil.training_consent', enabled: true },
        { flag_key: 'cards.build_with_phil', enabled: 'false' },
        { flag_key: 'unknown.flag', enabled: true },
      ],
    ];

    for (const rows of rowScenarios) {
      expect(resolveOrgFeatureFlagsForRing(rows, 'ring_2')).toEqual(resolveOrgFeatureFlags(rows));
    }
  });
});
