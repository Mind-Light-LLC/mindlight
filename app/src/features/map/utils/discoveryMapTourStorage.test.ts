import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  hasSeenMapTourLocally,
  markMapTourSeenLocally,
  mergeMapTourSeenToProfile,
} from './discoveryMapTourStorage';
import { profileApi } from '@api';

vi.mock('@api', () => ({
  profileApi: {
    updateProfile: vi.fn().mockResolvedValue({ data: null, error: null }),
  },
}));

const updateProfile = vi.mocked(profileApi.updateProfile);

describe('hasSeenMapTourLocally / markMapTourSeenLocally', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('reads false before the flag is set and true after marking it seen', () => {
    expect(hasSeenMapTourLocally()).toBe(false);
    markMapTourSeenLocally();
    expect(hasSeenMapTourLocally()).toBe(true);
  });
});

describe('mergeMapTourSeenToProfile', () => {
  let dateNowSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    updateProfile.mockClear();
    updateProfile.mockResolvedValue({ data: null, error: null });
    dateNowSpy = vi
      .spyOn(Date.prototype, 'toISOString')
      .mockReturnValue('2026-06-30T00:00:00.000Z');
  });

  afterEach(() => {
    dateNowSpy.mockRestore();
  });

  it('writes map_tour_seen_at and clears the local flag when one exists', async () => {
    markMapTourSeenLocally();

    await mergeMapTourSeenToProfile('profile-1');

    expect(updateProfile).toHaveBeenCalledWith('profile-1', {
      map_tour_seen_at: '2026-06-30T00:00:00.000Z',
    });
    expect(hasSeenMapTourLocally()).toBe(false);
  });

  it('no-ops when there is no local flag', async () => {
    await mergeMapTourSeenToProfile('profile-1');
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('no-ops without a profile id', async () => {
    markMapTourSeenLocally();
    await mergeMapTourSeenToProfile('');
    expect(updateProfile).not.toHaveBeenCalled();
    expect(hasSeenMapTourLocally()).toBe(true);
  });
});
