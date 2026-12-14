import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useResourceLimit } from './useResourceLimit';
import * as WorkspaceContext from '@contexts/WorkspaceContext';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}));

describe('useResourceLimit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns unlimited metrics in demo mode', () => {
    vi.mocked(WorkspaceContext.useWorkspace).mockReturnValue({
      isDemoMode: true,
      tierLimits: {},
    } as any);

    const { result } = renderHook(() => useResourceLimit('events', 5));

    expect(result.current.canCreate).toBe(true);
    expect(result.current.isUnlimited).toBe(true);
    expect(result.current.maxCount).toBe(Infinity);
    expect(result.current.remaining).toBe(Infinity);
    expect(result.current.isAtLimit).toBe(false);
  });

  it('returns blocking default if resource type is unknown', () => {
    vi.mocked(WorkspaceContext.useWorkspace).mockReturnValue({
      isDemoMode: false,
      tierLimits: { events: { max: 5, canCreate: true } },
    } as any);

    const { result } = renderHook(() => useResourceLimit('campaigns', 1));

    expect(result.current.canCreate).toBe(false);
    expect(result.current.isUnlimited).toBe(false);
    expect(result.current.maxCount).toBe(0);
    expect(result.current.remaining).toBe(0);
    expect(result.current.isAtLimit).toBe(true);
  });

  it('calculates limits correctly when under max', () => {
    vi.mocked(WorkspaceContext.useWorkspace).mockReturnValue({
      isDemoMode: false,
      tierLimits: {
        events: { max: 10, canCreate: true, previewOnly: false },
      },
    } as any);

    const { result } = renderHook(() => useResourceLimit('events', 8));

    expect(result.current.canCreate).toBe(true);
    expect(result.current.maxCount).toBe(10);
    expect(result.current.remaining).toBe(2);
    expect(result.current.isAtLimit).toBe(false);
  });

  it('blocks creation when at or over max limit', () => {
    vi.mocked(WorkspaceContext.useWorkspace).mockReturnValue({
      isDemoMode: false,
      tierLimits: {
        events: { max: 5, canCreate: true, previewOnly: false },
      },
    } as any);

    const { result } = renderHook(() => useResourceLimit('events', 5));

    expect(result.current.canCreate).toBe(false);
    expect(result.current.remaining).toBe(0);
    expect(result.current.isAtLimit).toBe(true);
  });

  it('handles explicit Infinity limit properly', () => {
    vi.mocked(WorkspaceContext.useWorkspace).mockReturnValue({
      isDemoMode: false,
      tierLimits: {
        events: { max: Infinity, canCreate: true, previewOnly: false },
      },
    } as any);

    const { result } = renderHook(() => useResourceLimit('events', 1000));

    expect(result.current.canCreate).toBe(true);
    expect(result.current.isUnlimited).toBe(true);
    expect(result.current.remaining).toBe(Infinity);
    expect(result.current.isAtLimit).toBe(false);
  });

  it('respects the canCreate false override', () => {
    vi.mocked(WorkspaceContext.useWorkspace).mockReturnValue({
      isDemoMode: false,
      tierLimits: {
        events: { max: 10, canCreate: false, previewOnly: true },
      },
    } as any);

    const { result } = renderHook(() => useResourceLimit('events', 2));

    // Even under max, canCreate override blocks it
    expect(result.current.canCreate).toBe(false);
    expect(result.current.remaining).toBe(8);
    expect(result.current.isAtLimit).toBe(false);
    expect(result.current.previewOnly).toBe(true);
  });
});
