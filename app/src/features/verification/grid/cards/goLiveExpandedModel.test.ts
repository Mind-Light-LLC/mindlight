import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CompliancePageDataValue } from '../data/compliancePageContext';
import { compliancePageFixture } from '../data/compliancePageFixture';
import { GO_LIVE_CARD } from './trustAndRecordCards';
import { useGoLiveExpandedModel } from './goLiveExpandedModel';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: GO_LIVE_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = compliancePageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(CompliancePageDataValue, { value: data, children });

describe('goLiveExpandedModel', () => {
  it('returns media-gallery gate cards and hides write actions at summary visibility', () => {
    const { result } = renderHook(() => useGoLiveExpandedModel(ctx('full')), { wrapper: wrap() });
    expect(result.current.items.length).toBeGreaterThan(0);

    const summary = renderHook(() => useGoLiveExpandedModel(ctx('summary')), { wrapper: wrap() });
    expect(summary.result.current.headerActions ?? []).toEqual([]);
  });
});
