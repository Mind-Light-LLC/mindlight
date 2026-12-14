import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture } from '../data/campaignsPageData';
import { GIFT_RANGE_CARD } from './campaignsCards';
import { useGiftRangeExpandedModel } from './giftRangeExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: GIFT_RANGE_CARD.card,
    page: 'campaigns',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useGiftRangeExpandedModel', () => {
  it('builds a pyramid graph-explorer model from real campaign data', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useGiftRangeExpandedModel(ctx('full')), { wrapper });
    expect(result.current.graph?.kind).toBe('pyramid');
    expect(result.current.metrics.length).toBeGreaterThan(0);
    expect(result.current.zeroLine).toBeTruthy();
  });

  it('respects summary visibility without leaking campaign details', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useGiftRangeExpandedModel(ctx('summary')), { wrapper });
    expect((result.current.headerActions ?? []).every((a) => !a.confirm)).toBe(true);
    expect(result.current.callout.note).not.toContain('Stage Door');
  });
});
