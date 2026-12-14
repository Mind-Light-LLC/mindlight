/**
 * The pure half of the Phil quality-review opt-out.
 *
 * Two contracts, both provable without a database, and both are things this repo
 * has already got wrong once elsewhere:
 *
 *   1. DEFAULT IS ENABLED, INCLUDING FOR GARBAGE. The SQL predicate
 *      (`public.phil_org_allows_quality_review`) opts out only on the literal
 *      JSON boolean `false`. If this reader disagreed, the toggle would show one
 *      state while the grader honored another, which is the exact shape of the
 *      `philAutonomyLevel` defect: a control whose UI and enforcement disagreed
 *      because nothing pinned them together.
 *   2. MERGE, NEVER OVERWRITE. `team_settings` is shared with
 *      `philAutonomyStore` and the four team toggles. Saving a privacy
 *      preference must not delete a governance key sitting beside it.
 *
 * What this file does NOT prove: that the database honors the flag. That lives
 * in SQL and is checked by introspecting the live function, not here.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  default: {
    get: vi.fn(),
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}));

import {
  DEFAULT_PHIL_QUALITY_REVIEW_ENABLED,
  fetchNonprofitConfidentialMode,
  mergeQualityReviewIntoTeamSettings,
  parseNonprofitConfidentialModeRead,
  parseNonprofitConfidentialModeWrite,
  PHIL_QUALITY_REVIEW_SETTINGS_KEY,
  qualityReviewFromTeamSettings,
  setNonprofitConfidentialMode,
} from './philQualityReviewStore';

describe('qualityReviewFromTeamSettings defaults to enabled', () => {
  it('resolves to enabled for every malformed bag', () => {
    for (const bad of [
      null,
      undefined,
      'philQualityReview',
      42,
      [],
      [{ philQualityReview: false }],
    ]) {
      expect(qualityReviewFromTeamSettings(bad)).toBe(DEFAULT_PHIL_QUALITY_REVIEW_ENABLED);
    }
  });

  it('resolves to enabled when the key is absent', () => {
    expect(qualityReviewFromTeamSettings({})).toBe(true);
    expect(qualityReviewFromTeamSettings({ requireApproval: true })).toBe(true);
  });

  it('opts out ONLY on the boolean false, matching the SQL predicate', () => {
    // `phil_org_allows_quality_review` compares against `'false'::jsonb`, so the
    // string "false", 0, and null all mean "still enabled" in the database.
    // Anything looser here would let the toggle lie.
    expect(qualityReviewFromTeamSettings({ [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: false })).toBe(
      false,
    );
    expect(qualityReviewFromTeamSettings({ [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: 'false' })).toBe(
      true,
    );
    expect(qualityReviewFromTeamSettings({ [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: 0 })).toBe(true);
    expect(qualityReviewFromTeamSettings({ [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: null })).toBe(true);
    expect(qualityReviewFromTeamSettings({ [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: true })).toBe(true);
  });
});

describe('mergeQualityReviewIntoTeamSettings preserves the rest of the bag', () => {
  it('keeps the other owners keys that share the bag', () => {
    const merged = mergeQualityReviewIntoTeamSettings(
      {
        philAutonomyLevel: 'safe',
        requireApproval: true,
        selfRegister: false,
        someFutureKey: { nested: 1 },
      },
      false,
    );
    expect(merged.philAutonomyLevel).toBe('safe');
    expect(merged.requireApproval).toBe(true);
    expect(merged.selfRegister).toBe(false);
    expect(merged.someFutureKey).toEqual({ nested: 1 });
    expect(merged[PHIL_QUALITY_REVIEW_SETTINGS_KEY]).toBe(false);
  });

  it('writes a real boolean so the SQL comparison can match it', () => {
    const merged = mergeQualityReviewIntoTeamSettings({}, false);
    expect(typeof merged[PHIL_QUALITY_REVIEW_SETTINGS_KEY]).toBe('boolean');
  });

  it('overwrites only its own key on a re-save', () => {
    const first = mergeQualityReviewIntoTeamSettings({ requireApproval: true }, false);
    const second = mergeQualityReviewIntoTeamSettings(first, true);
    expect(second[PHIL_QUALITY_REVIEW_SETTINGS_KEY]).toBe(true);
    expect(second.requireApproval).toBe(true);
  });

  it('starts from an empty bag when the column is null or malformed', () => {
    expect(mergeQualityReviewIntoTeamSettings(null, false)).toEqual({
      [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: false,
    });
    expect(mergeQualityReviewIntoTeamSettings('nonsense', true)).toEqual({
      [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: true,
    });
  });

  it('does not mutate the bag it was given', () => {
    const existing = { philAutonomyLevel: 'ask' };
    mergeQualityReviewIntoTeamSettings(existing, false);
    expect(existing).toEqual({ philAutonomyLevel: 'ask' });
  });

  it('round-trips through the reader', () => {
    expect(qualityReviewFromTeamSettings(mergeQualityReviewIntoTeamSettings({}, false))).toBe(
      false,
    );
    expect(qualityReviewFromTeamSettings(mergeQualityReviewIntoTeamSettings({}, true))).toBe(true);
  });
});

describe('Nonprofit confidential / HIPAA mode RPC helpers', () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it('parses boolean read responses and rejects non-booleans', () => {
    expect(parseNonprofitConfidentialModeRead(true)).toBe(true);
    expect(parseNonprofitConfidentialModeRead(false)).toBe(false);
    expect(() => parseNonprofitConfidentialModeRead(null)).toThrow(/boolean state/i);
    expect(() => parseNonprofitConfidentialModeRead('true')).toThrow(/boolean state/i);
  });

  it('parses jsonb write receipts and rejects malformed payloads', () => {
    expect(
      parseNonprofitConfidentialModeWrite({
        nonprofit_id: 'org-1',
        enabled: true,
        previous_enabled: false,
      }),
    ).toEqual({
      nonprofitId: 'org-1',
      enabled: true,
      previousEnabled: false,
    });

    expect(() => parseNonprofitConfidentialModeWrite(null)).toThrow(/did not return a result/i);
    expect(() => parseNonprofitConfidentialModeWrite([])).toThrow(/did not return a result/i);
    expect(() => parseNonprofitConfidentialModeWrite({ nonprofit_id: 'org-1' })).toThrow(
      /enabled flag/i,
    );
  });

  it('fetches confidential mode via get_nonprofit_confidential_mode and surfaces RPC errors', async () => {
    rpcMock.mockResolvedValueOnce({ data: true, error: null });
    await expect(fetchNonprofitConfidentialMode('  org-1  ')).resolves.toBe(true);
    expect(rpcMock).toHaveBeenCalledWith('get_nonprofit_confidential_mode', {
      p_nonprofit_id: 'org-1',
    });

    await expect(fetchNonprofitConfidentialMode('   ')).rejects.toThrow(
      /workspace id is required/i,
    );

    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'get_nonprofit_confidential_mode: active organization access required' },
    });
    await expect(fetchNonprofitConfidentialMode('org-1')).rejects.toThrow(
      /active organization access required/i,
    );
  });

  it('updates confidential mode via set_nonprofit_confidential_mode and surfaces one-way lock errors', async () => {
    rpcMock.mockResolvedValueOnce({
      data: { nonprofit_id: 'org-1', enabled: true, previous_enabled: false },
      error: null,
    });
    await expect(setNonprofitConfidentialMode('org-1', true)).resolves.toEqual({
      nonprofitId: 'org-1',
      enabled: true,
      previousEnabled: false,
    });
    expect(rpcMock).toHaveBeenCalledWith('set_nonprofit_confidential_mode', {
      p_nonprofit_id: 'org-1',
      p_enabled: true,
    });

    await expect(setNonprofitConfidentialMode('', true)).rejects.toThrow(
      /workspace id is required/i,
    );

    rpcMock.mockResolvedValueOnce({
      data: null,
      error: new Error(
        'set_nonprofit_confidential_mode: disabling confidential mode requires Mind Light platform-admin verification',
      ),
    });
    await expect(setNonprofitConfidentialMode('org-1', false)).rejects.toThrow(
      /disabling confidential mode requires Mind Light platform-admin verification/i,
    );
  });
});
