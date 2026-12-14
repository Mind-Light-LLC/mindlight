import { describe, it, expect } from 'vitest';
import {
  TOGGLE_KEYS,
  changedToggleKeys,
  mergeTogglesIntoBag,
  togglesFromBag,
} from './teamSettingsBag';
import { DEFAULT_TOGGLES } from './constants';

describe('togglesFromBag', () => {
  it('falls back to defaults for a missing, malformed or non-object bag', () => {
    expect(togglesFromBag(null)).toEqual(DEFAULT_TOGGLES);
    expect(togglesFromBag(undefined)).toEqual(DEFAULT_TOGGLES);
    expect(togglesFromBag('nope')).toEqual(DEFAULT_TOGGLES);
    expect(togglesFromBag([])).toEqual(DEFAULT_TOGGLES);
  });

  it('reads only booleans, so a malformed value never presents a policy as off', () => {
    const read = togglesFromBag({ selfRegister: 'yes', requireApproval: false });
    expect(read.selfRegister).toBe(DEFAULT_TOGGLES.selfRegister);
    expect(read.requireApproval).toBe(false);
  });

  it('ignores keys this panel does not own', () => {
    expect(togglesFromBag({ philAutonomyLevel: 'full' })).toEqual(DEFAULT_TOGGLES);
  });
});

describe('mergeTogglesIntoBag', () => {
  it('preserves every key another owner wrote', () => {
    const merged = mergeTogglesIntoBag(
      { philAutonomyLevel: 'full', somethingElse: 42 },
      { ...DEFAULT_TOGGLES, dataExport: true },
    );
    expect(merged.philAutonomyLevel).toBe('full');
    expect(merged.somethingElse).toBe(42);
    expect(merged.dataExport).toBe(true);
  });

  it('writes all four owned keys even when the bag started empty', () => {
    const merged = mergeTogglesIntoBag(null, DEFAULT_TOGGLES);
    for (const key of TOGGLE_KEYS) expect(merged[key]).toBe(DEFAULT_TOGGLES[key]);
  });

  it('does not mutate the bag it was given', () => {
    const existing = { philAutonomyLevel: 'ask', dataExport: false };
    mergeTogglesIntoBag(existing, { ...DEFAULT_TOGGLES, dataExport: true });
    expect(existing.dataExport).toBe(false);
  });
});

describe('changedToggleKeys', () => {
  it('is empty for identical toggles', () => {
    expect(changedToggleKeys(DEFAULT_TOGGLES, { ...DEFAULT_TOGGLES })).toEqual([]);
  });

  it('names only the keys that differ', () => {
    expect(changedToggleKeys(DEFAULT_TOGGLES, { ...DEFAULT_TOGGLES, dataExport: true })).toEqual([
      'dataExport',
    ]);
  });
});
