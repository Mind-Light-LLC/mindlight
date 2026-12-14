import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

import { assistantActions } from '@api';
import { expenseDraftPayload, usePhilArtifactApproval } from './usePhilArtifactApproval';

vi.mock('@api', () => ({
  assistantActions: {
    execute: vi.fn(async () => ({ success: true, message: 'ok' })),
  },
}));

vi.mock('../runtime/philUiActionBus', () => ({
  dispatchDashboardTabNavigation: vi.fn(),
}));

describe('usePhilArtifactApproval', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('dismiss hides artifact client-side', () => {
    const { result } = renderHook(() =>
      usePhilArtifactApproval({
        nonprofitId: 'np-1',
        draftKind: 'vendorArtifact',
        vendorDraft: {
          version: 1,
          title: 'Vendor',
          vendorName: 'Acme',
        },
      }),
    );
    act(() => result.current.onDismiss());
    expect(result.current.dismissed).toBe(true);
  });

  it('approving a $123.45 expense draft stages expense_request_create with 12345 cents', async () => {
    const { result } = renderHook(() =>
      usePhilArtifactApproval({
        nonprofitId: 'np-1',
        draftKind: 'expenseRequest',
        expenseDraft: {
          version: 1,
          title: 'Workshop supplies',
          amountCents: 12345,
          category: 'supplies',
          vendorName: 'Staples',
        },
      }),
    );
    await act(async () => {
      await result.current.onApprove?.();
    });
    expect(assistantActions.execute).toHaveBeenCalledWith(
      'expense_request_create',
      {
        description: 'Workshop supplies',
        amount_cents: 12345,
        category: 'supplies',
        vendor: 'Staples',
      },
      'np-1',
    );
  });

  it('never stages an expense draft that has no amount', async () => {
    expect(expenseDraftPayload({ version: 1, title: 'Paper' })).toBeNull();
    expect(expenseDraftPayload({ version: 1, title: 'Paper', amountCents: 0 })).toBeNull();
    const { result } = renderHook(() =>
      usePhilArtifactApproval({
        nonprofitId: 'np-1',
        draftKind: 'expenseRequest',
        expenseDraft: { version: 1, title: 'Paper' },
      }),
    );
    await act(async () => {
      await result.current.onApprove?.();
    });
    expect(assistantActions.execute).not.toHaveBeenCalled();
    expect(result.current.error).toContain('no amount');
  });
});
