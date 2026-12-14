import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeLocalFavoritesToProfile } from './mergeLocalFavorites';
import { impactApi } from '@api';

vi.mock('@api', () => ({
  impactApi: {
    saveNonprofit: vi.fn().mockResolvedValue({ data: null, error: null }),
  },
}));

const saveNonprofit = vi.mocked(impactApi.saveNonprofit);

describe('mergeLocalFavoritesToProfile', () => {
  let dispatchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    saveNonprofit.mockClear();
    saveNonprofit.mockResolvedValue({ data: null, error: null });
    dispatchSpy = vi.spyOn(window, 'dispatchEvent');
  });

  afterEach(() => {
    dispatchSpy.mockRestore();
  });

  it('merges each localStorage id via impactApi.saveNonprofit, clears the key, and dispatches favoritesUpdated', async () => {
    localStorage.setItem('favorites', JSON.stringify(['np-1', 'np-2']));

    await mergeLocalFavoritesToProfile('profile-1');

    expect(saveNonprofit).toHaveBeenCalledTimes(2);
    expect(saveNonprofit).toHaveBeenCalledWith('profile-1', 'np-1');
    expect(saveNonprofit).toHaveBeenCalledWith('profile-1', 'np-2');
    expect(localStorage.getItem('favorites')).toBeNull();
    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'favoritesUpdated' }));
  });

  it('no-ops on absent storage', async () => {
    await mergeLocalFavoritesToProfile('profile-1');
    expect(saveNonprofit).not.toHaveBeenCalled();
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('no-ops on an empty favorites array', async () => {
    localStorage.setItem('favorites', JSON.stringify([]));
    await mergeLocalFavoritesToProfile('profile-1');
    expect(saveNonprofit).not.toHaveBeenCalled();
    expect(localStorage.getItem('favorites')).toBe('[]');
  });

  it('no-ops on malformed storage (invalid JSON and non-array payloads)', async () => {
    localStorage.setItem('favorites', 'not-json{');
    await mergeLocalFavoritesToProfile('profile-1');
    expect(saveNonprofit).not.toHaveBeenCalled();

    localStorage.setItem('favorites', JSON.stringify({ nope: true }));
    await mergeLocalFavoritesToProfile('profile-1');
    expect(saveNonprofit).not.toHaveBeenCalled();
  });

  it('skips non-string and empty entries while merging the valid ones', async () => {
    localStorage.setItem('favorites', JSON.stringify(['np-1', 42, '', null, 'np-2']));
    await mergeLocalFavoritesToProfile('profile-1');
    expect(saveNonprofit).toHaveBeenCalledTimes(2);
    expect(saveNonprofit).toHaveBeenCalledWith('profile-1', 'np-1');
    expect(saveNonprofit).toHaveBeenCalledWith('profile-1', 'np-2');
  });

  it('no-ops without a profile id', async () => {
    localStorage.setItem('favorites', JSON.stringify(['np-1']));
    await mergeLocalFavoritesToProfile('');
    expect(saveNonprofit).not.toHaveBeenCalled();
    expect(localStorage.getItem('favorites')).toBe(JSON.stringify(['np-1']));
  });

  it('is replay-safe: partial rejections (UNIQUE-constraint replays) are absorbed and the merge still completes', async () => {
    localStorage.setItem('favorites', JSON.stringify(['np-1', 'np-dup', 'np-3']));
    saveNonprofit.mockImplementation((_profileId: string, nonprofitId: string) =>
      nonprofitId === 'np-dup'
        ? Promise.reject(new Error('duplicate key value violates unique constraint'))
        : Promise.resolve({ data: null, error: null }),
    );

    await expect(mergeLocalFavoritesToProfile('profile-1')).resolves.toBeUndefined();

    expect(saveNonprofit).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem('favorites')).toBeNull();
    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'favoritesUpdated' }));
  });

  it('a second run after success no-ops on the now-empty storage (both call sites can coexist)', async () => {
    localStorage.setItem('favorites', JSON.stringify(['np-1']));
    await mergeLocalFavoritesToProfile('profile-1');
    expect(saveNonprofit).toHaveBeenCalledTimes(1);

    saveNonprofit.mockClear();
    await mergeLocalFavoritesToProfile('profile-1');
    expect(saveNonprofit).not.toHaveBeenCalled();
  });
});
