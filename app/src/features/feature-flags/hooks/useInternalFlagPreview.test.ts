import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useInternalFlagPreview } from './useInternalFlagPreview';

describe('useInternalFlagPreview', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('returns empty overrides and no-op mutators for non-internal emails', () => {
    const { result } = renderHook(() => useInternalFlagPreview('user@example.org'));
    expect(result.current.isInternalMindlightUser).toBe(false);
    act(() => result.current.setInternalFlagPreview('beta_ui', true));
    expect(result.current.internalPreviewOverrides).toEqual({});
  });

  it('sets and clears preview overrides for @mindlight.studio emails', () => {
    const { result } = renderHook(() => useInternalFlagPreview('dev@mindlight.studio'));
    expect(result.current.isInternalMindlightUser).toBe(true);
    act(() => result.current.setInternalFlagPreview('beta_ui', true));
    expect(result.current.internalPreviewOverrides).toEqual({ beta_ui: true });
    act(() => result.current.clearInternalFlagPreviews());
    expect(result.current.internalPreviewOverrides).toEqual({});
  });
});
