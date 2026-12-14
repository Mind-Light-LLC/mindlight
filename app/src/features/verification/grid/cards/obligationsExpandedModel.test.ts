import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CompliancePageDataValue } from '../data/compliancePageContext';
import { compliancePageFixture } from '../data/compliancePageFixture';
import { ComplianceCardDoorsProvider, OBLIGATIONS_CARD } from './postureCards';
import { useObligationsExpandedModel } from './obligationsExpandedModel';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: OBLIGATIONS_CARD.card,
  page: 'verification',
  visibility,
  readOnlyActor: null,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = compliancePageFixture(), onOpenSurface = vi.fn()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(
      CompliancePageDataValue,
      { value: data },
      createElement(
        ComplianceCardDoorsProvider,
        { value: { initialObligationsTab: 'filing', onOpenSurface } },
        children,
      ),
    );

describe('obligationsExpandedModel', () => {
  it('returns gantt graph-explorer model from compliance posture and redacts actions at summary', () => {
    const { result } = renderHook(() => useObligationsExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.graph?.kind).toBe('gantt');

    const summary = renderHook(() => useObligationsExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.headerActions ?? []).toEqual([]);
  });

  it('wires draft-brief, recheck, failed retry, and lane drill-down actions', async () => {
    const retry = vi.fn();
    const onOpenSurface = vi.fn();
    const context = ctx('full');
    const data = compliancePageFixture({ retry });

    const { result } = renderHook(() => useObligationsExpandedModel(context), {
      wrapper: wrap(data, onOpenSurface),
    });

    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'recheck' });
    });
    expect(retry).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'draft-brief' });
    });
    expect(context.collapse).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.handlers?.onSelectItem?.('governance');
    });
    expect(result.current.lens?.activeId).toBe('governance');

    act(() => {
      result.current.handlers?.onSelectItem?.('governance');
    });
    expect(onOpenSurface).toHaveBeenCalledWith('verification:governance');

    const failedData = compliancePageFixture({
      retry,
      reads: {
        ...data.reads,
        obligations: { state: 'failed', error: 'Posture read failed' },
      },
    });
    const failedHook = renderHook(() => useObligationsExpandedModel(ctx('full')), {
      wrapper: wrap(failedData, onOpenSurface),
    });
    expect(failedHook.result.current.headerActions?.[0]?.id).toBe('recheck');
    await act(async () => {
      await failedHook.result.current.handlers?.onAction?.({ actionId: 'recheck' });
    });
    expect(retry).toHaveBeenCalledTimes(2);
  });
});
