import { describe, expect, it } from 'vitest';
import {
  autonomyFromTeamSettings,
  DEFAULT_PHIL_AUTONOMY_LEVEL,
  mergeAutonomyIntoTeamSettings,
  PHIL_AUTONOMY_SETTINGS_KEY,
} from './philAutonomyStore';

/**
 * Track C3. Two contracts matter here and both are pure, so they are provable
 * without a database:
 *
 *   1. FAIL-SAFE READ. Every unreadable or malformed state resolves to `ask`,
 *      so a bad read can only ever tighten Phil's reach, never widen it.
 *   2. MERGE, NEVER OVERWRITE. `team_settings` is a shared jsonb bag that also
 *      carries `requireApproval` and `selfRegister`. Saving the autonomy level
 *      must not delete a governance key that happens to live beside it.
 */

describe('autonomyFromTeamSettings fails safe', () => {
  it('resolves to the most restrictive level for every malformed bag', () => {
    for (const bad of [null, undefined, 'ask', 42, [], [{ philAutonomyLevel: 'full' }]]) {
      expect(autonomyFromTeamSettings(bad)).toBe(DEFAULT_PHIL_AUTONOMY_LEVEL);
    }
  });

  it('resolves to ask when the key is absent or not a level', () => {
    expect(autonomyFromTeamSettings({})).toBe('ask');
    expect(autonomyFromTeamSettings({ requireApproval: true })).toBe('ask');
    expect(autonomyFromTeamSettings({ [PHIL_AUTONOMY_SETTINGS_KEY]: 'FULL' })).toBe('ask');
    expect(autonomyFromTeamSettings({ [PHIL_AUTONOMY_SETTINGS_KEY]: true })).toBe('ask');
    expect(autonomyFromTeamSettings({ [PHIL_AUTONOMY_SETTINGS_KEY]: null })).toBe('ask');
  });

  it('reads each real level back', () => {
    for (const level of ['ask', 'safe', 'full'] as const) {
      expect(autonomyFromTeamSettings({ [PHIL_AUTONOMY_SETTINGS_KEY]: level })).toBe(level);
    }
  });
});

describe('mergeAutonomyIntoTeamSettings preserves the rest of the bag', () => {
  it('keeps the other governance keys that share the bag', () => {
    const merged = mergeAutonomyIntoTeamSettings(
      { requireApproval: true, selfRegister: false, someFutureKey: { nested: 1 } },
      'safe',
    );
    expect(merged.requireApproval).toBe(true);
    expect(merged.selfRegister).toBe(false);
    expect(merged.someFutureKey).toEqual({ nested: 1 });
    expect(merged[PHIL_AUTONOMY_SETTINGS_KEY]).toBe('safe');
  });

  it('overwrites only the autonomy key on a re-save', () => {
    const first = mergeAutonomyIntoTeamSettings({ requireApproval: true }, 'full');
    const second = mergeAutonomyIntoTeamSettings(first, 'ask');
    expect(second[PHIL_AUTONOMY_SETTINGS_KEY]).toBe('ask');
    expect(second.requireApproval).toBe(true);
  });

  it('starts from an empty bag when the column is null or malformed', () => {
    expect(mergeAutonomyIntoTeamSettings(null, 'safe')).toEqual({
      [PHIL_AUTONOMY_SETTINGS_KEY]: 'safe',
    });
    expect(mergeAutonomyIntoTeamSettings('nonsense', 'safe')).toEqual({
      [PHIL_AUTONOMY_SETTINGS_KEY]: 'safe',
    });
  });

  it('does not mutate the bag it was given', () => {
    const existing = { requireApproval: true };
    mergeAutonomyIntoTeamSettings(existing, 'full');
    expect(existing).toEqual({ requireApproval: true });
  });
});
