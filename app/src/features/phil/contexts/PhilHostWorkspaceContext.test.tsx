// @vitest-environment jsdom
import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilHostWorkspaceProvider, usePhilHostWorkspace } from './PhilHostWorkspaceContext';

describe('PhilHostWorkspaceContext', () => {
  it('returns null outside a PhilHostWorkspaceProvider', () => {
    const { result } = renderHook(() => usePhilHostWorkspace());
    expect(result.current).toBeNull();
  });

  it('returns null when modeKey is null or empty', () => {
    const { result, rerender } = renderHook(() => usePhilHostWorkspace(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <PhilHostWorkspaceProvider modeKey={null} entityId="app-1" surfaceId="grants:app-1">
          {children}
        </PhilHostWorkspaceProvider>
      ),
    });
    expect(result.current).toBeNull();

    rerender();
    expect(result.current).toBeNull();
  });

  it('provides modeKey with null defaults for entityId and surfaceId', () => {
    const { result } = renderHook(() => usePhilHostWorkspace(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <PhilHostWorkspaceProvider modeKey="grants">{children}</PhilHostWorkspaceProvider>
      ),
    });
    expect(result.current).toEqual({
      modeKey: 'grants',
      entityId: null,
      surfaceId: null,
    });
  });

  it('provides full modeKey, entityId, and surfaceId when hosted on a workspace record or section', () => {
    const { result } = renderHook(() => usePhilHostWorkspace(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <PhilHostWorkspaceProvider modeKey="donors" entityId="donor-42" surfaceId="donors:segments">
          {children}
        </PhilHostWorkspaceProvider>
      ),
    });
    expect(result.current).toEqual({
      modeKey: 'donors',
      entityId: 'donor-42',
      surfaceId: 'donors:segments',
    });
  });
});
