import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFavorites } from './useFavorites';

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useFavorites', () => {
  let localStorageMock;

  beforeEach(() => {
    // Mock localStorage
    localStorageMock = {};
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(
      (key) => localStorageMock[key] || null,
    );
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key, value) => {
      localStorageMock[key] = value;
    });
    vi.spyOn(window, 'dispatchEvent').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes with empty favorites when nothing in localStorage', async () => {
    const { result } = renderHook(() => useFavorites());
    expect(result.current.favorites).toEqual([]);
  });

  it('initializes from localStorage', async () => {
    localStorageMock['favorites'] = JSON.stringify(['np-1', 'np-2']);
    const { result } = renderHook(() => useFavorites());
    expect(result.current.favorites).toEqual(['np-1', 'np-2']);
  });

  it('initializes from initialFavorites when localStorage is empty', async () => {
    const { result } = renderHook(() => useFavorites(['np-default']));
    expect(result.current.favorites).toEqual(['np-default']);
  });

  it('isFavorite returns true for favorited items', async () => {
    localStorageMock['favorites'] = JSON.stringify(['np-1']);
    const { result } = renderHook(() => useFavorites());
    expect(result.current.isFavorite('np-1')).toBe(true);
    expect(result.current.isFavorite('np-2')).toBe(false);
  });

  it('toggleFavorite adds a new favorite', async () => {
    const { result } = renderHook(() => useFavorites());

    act(() => result.current.toggleFavorite('np-1'));

    expect(result.current.favorites).toEqual(['np-1']);
    expect(result.current.isFavorite('np-1')).toBe(true);
  });

  it('toggleFavorite removes an existing favorite', async () => {
    localStorageMock['favorites'] = JSON.stringify(['np-1', 'np-2']);
    const { result } = renderHook(() => useFavorites());

    act(() => result.current.toggleFavorite('np-1'));

    expect(result.current.favorites).toEqual(['np-2']);
  });

  it('persists favorites to localStorage', async () => {
    const { result } = renderHook(() => useFavorites());

    act(() => result.current.toggleFavorite('np-1'));

    expect(localStorage.setItem).toHaveBeenCalledWith('favorites', JSON.stringify(['np-1']));
  });

  it('dispatches favoritesUpdated event', async () => {
    const { result } = renderHook(() => useFavorites());

    act(() => result.current.toggleFavorite('np-1'));

    expect(window.dispatchEvent).toHaveBeenCalled();
  });

  it('handles localStorage read errors gracefully', async () => {
    Storage.prototype.getItem.mockImplementation(() => {
      throw new Error('Storage full');
    });
    const { result } = renderHook(() => useFavorites(['fallback']));
    expect(result.current.favorites).toEqual(['fallback']);
  });
});
