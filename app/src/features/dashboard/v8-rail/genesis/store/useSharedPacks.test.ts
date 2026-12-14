import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSharedPacks } from './useSharedPacks';

describe('useSharedPacks', () => {
  it('returns an empty ready state in production until the store read API lands', () => {
    const { result } = renderHook(() => useSharedPacks());
    expect(result.current).toEqual({
      status: 'ready',
      packs: [],
      truncated: false,
    });
  });
});
