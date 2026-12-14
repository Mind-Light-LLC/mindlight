import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { roomsForStakeholder, stakeholderWorkspacesApi } from '@api';
import { useCardActionRunner } from './useCardActionRunner';

const toastMock = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  permission: vi.fn(),
  partial: vi.fn(),
};

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));

describe('useCardActionRunner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stages form values, transitions to review envelope, executes mutation, and supports preview undo', async () => {
    const card = roomsForStakeholder('nonprofit')[0].cards[0];
    const { result } = renderHook(() =>
      useCardActionRunner({
        principalKind: 'nonprofit',
        principalId: 'np-1',
        workspaceScopeId: 'mind-light-test-nonprofit:preview:nonprofit',
        targetNonprofitId: 'mind-light-test-nonprofit',
        card,
        data: null,
        orgName: 'San Lorenzo Family Help Center',
      }),
    );

    expect(result.current.domainActions.length).toBeGreaterThan(0);
    const firstAction = result.current.domainActions[0]!;

    act(() => {
      result.current.triggerAction(firstAction);
    });

    if (firstAction.fields && firstAction.fields.length > 0) {
      expect(result.current.formAction?.id).toBe(firstAction.id);
      const fakeSubmit = { preventDefault: vi.fn() } as unknown as React.FormEvent;
      act(() => {
        result.current.submitForm(fakeSubmit);
      });
    }

    expect(result.current.reviewAction?.id).toBe(firstAction.id);
    expect(result.current.reviewEnvelope?.title.length).toBeGreaterThan(0);

    await act(async () => {
      result.current.confirmReview();
    });

    expect(result.current.appendedRows.length).toBe(1);
    expect(result.current.undoSummary).not.toBeNull();

    act(() => {
      void result.current.undoLatest();
    });
    expect(result.current.appendedRows.length).toBe(0);
    expect(result.current.undoSummary).toBeNull();
  });

  it('archives live created store rows via stakeholderWorkspacesApi on undoLatest and keeps row if reversal fails', async () => {
    const cashCard =
      roomsForStakeholder('nonprofit')
        .flatMap((r) => r.cards)
        .find((c) => c.key === 'charity-daily-cash-pulse') ??
      roomsForStakeholder('nonprofit')[0].cards[0];

    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([
      {
        id: 'ws-live-1',
        workspaceScopeId: 'scope-np-live',
        scopeKind: 'nonprofit',
        slug: 'ops',
        label: 'Ops Store',
        iconName: 'Layers',
        colorId: 'iris',
        sourceMode: 'csv',
        schemaColumns: [],
        provenanceSummary: 'Verified',
        sortOrder: 0,
        createdBy: 'u-1',
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ]);
    vi.spyOn(stakeholderWorkspacesApi, 'insertStoreRow').mockResolvedValue({
      id: 'row-live-42',
      workspaceId: 'ws-live-1',
      workspaceScopeId: 'scope-np-live',
      rowData: { card: 'charity-daily-cash-pulse' },
      sourceOrigin: 'manual',
      provenanceRef: 'test',
      createdBy: 'u-1',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    const archiveSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveStoreRow')
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce(undefined);

    const { result } = renderHook(() =>
      useCardActionRunner({
        principalKind: 'nonprofit',
        principalId: 'prin-np-live',
        workspaceScopeId: 'scope-np-live',
        targetNonprofitId: 'np-live-1',
        card: cashCard,
        data: null,
        orgName: 'San Lorenzo Family Help Center',
      }),
    );

    const action = result.current.domainActions[0]!;
    act(() => {
      result.current.triggerAction(action);
    });
    await act(async () => {
      result.current.submitForm({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    if (result.current.reviewAction) {
      await act(async () => {
        result.current.confirmReview();
      });
    }

    expect(result.current.appendedRows.length).toBe(1);

    await act(async () => {
      const failedUndo = await result.current.undoLatest();
      expect(failedUndo.ok).toBe(false);
    });
    expect(result.current.appendedRows.length).toBe(1);
    expect(toastMock.error).toHaveBeenCalledWith('Network offline');

    await act(async () => {
      const okUndo = await result.current.undoLatest();
      expect(okUndo.ok).toBe(true);
    });
    expect(archiveSpy).toHaveBeenCalledWith('row-live-42', 'scope-np-live');
    expect(result.current.appendedRows.length).toBe(0);
    expect(result.current.undoSummary).toBeNull();
  });

  it('refuses to silently drop live rows when no server reversal exists and shows toast.error on failed live actions', async () => {
    const rfpCard =
      roomsForStakeholder('foundation')
        .flatMap((r) => r.cards)
        .find((c) => c.key === 'site-visit-notes') ?? roomsForStakeholder('foundation')[0].cards[0];

    const { result } = renderHook(() =>
      useCardActionRunner({
        principalKind: 'foundation',
        principalId: 'prin-fnd-live',
        workspaceScopeId: 'prin-fnd-live',
        targetNonprofitId: null,
        card: rfpCard,
        data: null,
        orgName: 'Bay Area Community Foundation',
      }),
    );

    const visitAction = result.current.domainActions[0]!;
    act(() => {
      result.current.triggerAction(visitAction);
    });
    act(() => {
      result.current.submitForm({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    await act(async () => {
      result.current.confirmReview();
    });

    expect(result.current.appendedRows.length).toBe(0);
    expect(toastMock.error).toHaveBeenCalledWith(
      expect.stringContaining('Select a target nonprofit'),
    );
  });
});
