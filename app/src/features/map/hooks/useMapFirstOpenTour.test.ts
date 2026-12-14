import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMapFirstOpenTour } from './useMapFirstOpenTour';

const h = vi.hoisted(() => ({
  user: null as { id?: string } | null,
  profile: null as Record<string, unknown> | null,
  profileLoading: false,
  hasSeenMapTourLocally: vi.fn(),
  markMapTourSeenLocally: vi.fn(),
  markMapTourSeenOnProfile: vi.fn(),
  mergeMapTourSeenToProfile: vi.fn(),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: h.user }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: h.profile, profileLoading: h.profileLoading }),
}));

vi.mock('../utils/discoveryMapTourStorage', () => ({
  hasSeenMapTourLocally: h.hasSeenMapTourLocally,
  markMapTourSeenLocally: h.markMapTourSeenLocally,
  markMapTourSeenOnProfile: h.markMapTourSeenOnProfile,
  mergeMapTourSeenToProfile: h.mergeMapTourSeenToProfile,
}));

describe('useMapFirstOpenTour', () => {
  beforeEach(() => {
    h.user = null;
    h.profile = null;
    h.profileLoading = false;
    h.hasSeenMapTourLocally.mockReset().mockReturnValue(false);
    h.markMapTourSeenLocally.mockReset();
    h.markMapTourSeenOnProfile.mockReset().mockResolvedValue(undefined);
    h.mergeMapTourSeenToProfile.mockReset().mockResolvedValue(undefined);
  });

  it('shows the tour to an anonymous visitor who has not seen it locally', () => {
    const { result } = renderHook(() => useMapFirstOpenTour());
    expect(result.current.shouldShow).toBe(true);
  });

  it('hides the tour from an anonymous visitor who already saw it locally', () => {
    h.hasSeenMapTourLocally.mockReturnValue(true);
    const { result } = renderHook(() => useMapFirstOpenTour());
    expect(result.current.shouldShow).toBe(false);
  });

  it('dismiss() marks it seen locally and hides it immediately for an anonymous visitor', () => {
    const { result } = renderHook(() => useMapFirstOpenTour());
    expect(result.current.shouldShow).toBe(true);
    act(() => result.current.dismiss());
    expect(h.markMapTourSeenLocally).toHaveBeenCalledTimes(1);
    expect(h.markMapTourSeenOnProfile).not.toHaveBeenCalled();
    expect(result.current.shouldShow).toBe(false);
  });

  it('waits for the profile to load before showing a signed-in visitor anything', () => {
    h.user = { id: 'user-1' };
    h.profileLoading = true;
    const { result } = renderHook(() => useMapFirstOpenTour());
    expect(result.current.shouldShow).toBe(false);
  });

  it('shows the tour to a signed-in visitor whose profile has no map_tour_seen_at', () => {
    h.user = { id: 'user-1' };
    h.profile = { id: 'user-1' };
    const { result } = renderHook(() => useMapFirstOpenTour());
    expect(result.current.shouldShow).toBe(true);
  });

  it('hides the tour from a signed-in visitor whose profile already has map_tour_seen_at', () => {
    h.user = { id: 'user-1' };
    h.profile = { id: 'user-1', map_tour_seen_at: '2026-06-30T00:00:00.000Z' };
    const { result } = renderHook(() => useMapFirstOpenTour());
    expect(result.current.shouldShow).toBe(false);
  });

  it('dismiss() writes map_tour_seen_at on the profile for a signed-in visitor', () => {
    h.user = { id: 'user-1' };
    h.profile = { id: 'user-1' };
    const { result } = renderHook(() => useMapFirstOpenTour());
    act(() => result.current.dismiss());
    expect(h.markMapTourSeenOnProfile).toHaveBeenCalledWith('user-1');
    expect(h.markMapTourSeenLocally).not.toHaveBeenCalled();
    expect(result.current.shouldShow).toBe(false);
  });

  it('runs the anon-to-auth merge exactly once when a user id becomes available', () => {
    h.user = { id: 'user-1' };
    h.profile = { id: 'user-1' };
    const { rerender } = renderHook(() => useMapFirstOpenTour());
    rerender();
    rerender();
    expect(h.mergeMapTourSeenToProfile).toHaveBeenCalledTimes(1);
    expect(h.mergeMapTourSeenToProfile).toHaveBeenCalledWith('user-1');
  });

  it('does not run the merge for an anonymous visitor', () => {
    renderHook(() => useMapFirstOpenTour());
    expect(h.mergeMapTourSeenToProfile).not.toHaveBeenCalled();
  });
});
