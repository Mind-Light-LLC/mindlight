import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture } from '../data/campaignsPageData';
import { RAISED_CARD } from './campaignsCards';
import { useRaisedExpandedModel } from './raisedExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: RAISED_CARD.card,
    page: 'campaigns',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useRaisedExpandedModel', () => {
  it('builds a sankey graph-explorer model from campaign totals', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useRaisedExpandedModel(ctx('full')), { wrapper });
    expect(result.current.graph?.kind).toBe('sankey');
    expect(result.current.metrics.length).toBeGreaterThan(0);
    expect(result.current.zeroLine).toBeTruthy();
  });

  it('hides write actions at summary visibility', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useRaisedExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.headerActions ?? []).toHaveLength(0);
  });
});
