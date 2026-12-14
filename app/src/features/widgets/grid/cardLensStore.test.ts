import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CARD_LENS_ORG_STORAGE_KEY,
  CARD_LENS_PERSONAL_STORAGE_KEY,
  CARD_LENS_UPDATED_EVENT,
  clearCardLensOverride,
  isCardLensCustomized,
  readCardLensOverride,
  useCardLensConfig,
  writeCardLensOverride,
} from './cardLensStore';

describe('cardLensStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('reads null by default and writes personal and org overrides under scoped keys', () => {
    expect(readCardLensOverride('finances', 'runway', 'org-1')).toBeNull();
    expect(isCardLensCustomized(null)).toBe(false);

    const onUpdated = vi.fn();
    window.addEventListener(CARD_LENS_UPDATED_EVENT, onUpdated);

    const savedOrg = writeCardLensOverride({
      page: 'finances',
      cardKey: 'runway',
      orgKey: 'org-1',
      scope: 'org',
      patch: {
        window: 'fiscal_year',
        markOverride: 'bars',
      },
    });
    expect(savedOrg.scope).toBe('org');
    expect(window.localStorage.getItem(CARD_LENS_ORG_STORAGE_KEY)).toContain(
      'org-1:finances:runway',
    );
    expect(readCardLensOverride('finances', 'runway', 'org-1')).toMatchObject({
      window: 'fiscal_year',
      markOverride: 'bars',
      scope: 'org',
    });

    const savedPersonal = writeCardLensOverride(
      'finances',
      'runway',
      { title: 'Operating cash', thresholdAmount: 25000, philAuthority: 'approve' },
      'org-1',
    );
    expect(savedPersonal.scope).toBe('personal');
    expect(window.localStorage.getItem(CARD_LENS_PERSONAL_STORAGE_KEY)).toContain(
      'org-1:finances:runway',
    );
    expect(readCardLensOverride('finances', 'runway', 'org-1')).toMatchObject({
      title: 'Operating cash',
      window: 'fiscal_year',
      markOverride: 'bars',
      thresholdAmount: 25000,
      philAuthority: 'approve',
      scope: 'personal',
    });
    expect(onUpdated).toHaveBeenCalledTimes(2);
    window.removeEventListener(CARD_LENS_UPDATED_EVENT, onUpdated);
  });

  it('prefers a newer org override when saved after a personal override and clears cleanly', () => {
    writeCardLensOverride('grants', 'deadlines', { title: 'My deadlines' }, null);
    writeCardLensOverride({
      page: 'grants',
      cardKey: 'deadlines',
      orgKey: null,
      scope: 'org',
      patch: { title: 'Agency deadlines', sentence: 'Next 30 days across programs.' },
    });

    const merged = readCardLensOverride('grants', 'deadlines', undefined);
    expect(merged).toMatchObject({
      title: 'Agency deadlines',
      sentence: 'Next 30 days across programs.',
      scope: 'org',
    });
    expect(isCardLensCustomized(merged)).toBe(true);

    clearCardLensOverride('grants', 'deadlines');
    expect(readCardLensOverride('grants', 'deadlines')).toBeNull();
    expect(window.localStorage.getItem(CARD_LENS_PERSONAL_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(CARD_LENS_ORG_STORAGE_KEY)).toBeNull();
  });

  it('ignores malformed storage entries and reacts live inside useCardLensConfig', () => {
    window.localStorage.setItem(CARD_LENS_PERSONAL_STORAGE_KEY, '{broken-json');
    expect(readCardLensOverride('donors', 'lapsed', 'org-a')).toBeNull();

    window.localStorage.setItem(
      CARD_LENS_PERSONAL_STORAGE_KEY,
      JSON.stringify({ 'org-a:donors:lapsed': { invalid: true } }),
    );
    expect(readCardLensOverride('donors', 'lapsed', 'org-a')).toBeNull();

    const { result } = renderHook(() => useCardLensConfig('donors', 'lapsed', 'org-a'));
    expect(result.current.isCustomized).toBe(false);
    expect(result.current.philAuthority).toBe('suggest');

    act(() => {
      result.current.savePersonal({
        filterQuery: 'major donors',
        philAuthority: 'auto',
        updatedBy: 'phil',
      });
    });
    expect(result.current.isCustomized).toBe(true);
    expect(result.current.philAuthority).toBe('auto');
    expect(result.current.override?.filterQuery).toBe('major donors');
    expect(result.current.override?.updatedBy).toBe('phil');

    act(() => {
      writeCardLensOverride('finances', 'other-card', { title: 'Unrelated' }, 'org-a');
    });
    expect(result.current.override?.title).toBeUndefined();

    act(() => {
      result.current.saveOrg({ window: 'next_90_days' });
    });
    expect(result.current.override?.window).toBe('next_90_days');

    act(() => {
      result.current.reset();
    });
    expect(result.current.override).toBeNull();
    expect(result.current.isCustomized).toBe(false);
    expect(result.current.philAuthority).toBe('suggest');
  });
});
