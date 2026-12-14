import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findStakeholderRoom, stakeholderWorkspacesApi } from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE } from './stakeholderCardProjections';
import { resolveStakeholderInitialBundle, useRoomCardArrangement } from './useRoomCardArrangement';

describe('useRoomCardArrangement & resolveStakeholderInitialBundle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('resolves initial bundles across explicit, preview sample, false, and live modes', () => {
    expect(
      resolveStakeholderInitialBundle({
        initialBundle: { rfps: [] },
        kind: 'foundation',
        targetNonprofitId: null,
        displayOrgName: 'Org',
      }),
    ).toEqual({ rfps: [] });
    expect(
      resolveStakeholderInitialBundle({
        testOrgPreviewSampleMode: false,
        kind: 'foundation',
        targetNonprofitId: null,
        displayOrgName: 'Org',
      }),
    ).toBe(EMPTY_STAKEHOLDER_BUNDLE);
    expect(
      resolveStakeholderInitialBundle({
        testOrgPreviewSampleMode: true,
        kind: 'corporate',
        targetNonprofitId: null,
        displayOrgName: 'Acme',
      })?.previewMetrics,
    ).toBeDefined();
    expect(
      resolveStakeholderInitialBundle({
        kind: 'corporate',
        targetNonprofitId: null,
        displayOrgName: 'Acme',
      }),
    ).toBeUndefined();
  });

  it('persists card layout updates in preview localStorage and reports API errors on live scopes', async () => {
    const room = findStakeholderRoom('corporate', 'giving')!;
    const onNotify = { success: vi.fn(), error: vi.fn() };
    const { result } = renderHook(() =>
      useRoomCardArrangement({
        scopeId: 'org:preview:corporate',
        activeRoom: room,
        persistedLayouts: [],
        onNotify,
      }),
    );

    act(() => {
      result.current.updateCardLayout('csr-pool', { sizeSpan: '4x1', hidden: true }, 'Saved.');
    });
    expect(onNotify.success).toHaveBeenCalledWith('Saved.');
    expect(result.current.hiddenCards.map((c) => c.definition.key)).toContain('csr-pool');

    vi.spyOn(stakeholderWorkspacesApi, 'saveCardLayouts').mockRejectedValueOnce(
      new Error('Denied'),
    );
    const live = renderHook(() =>
      useRoomCardArrangement({
        scopeId: 'corp-live',
        activeRoom: room,
        persistedLayouts: [],
        onNotify,
      }),
    );
    await act(async () => {
      await live.result.current.persistLayouts([], 'Done');
    });
    expect(onNotify.error).toHaveBeenCalledWith('Denied');
  });
});
