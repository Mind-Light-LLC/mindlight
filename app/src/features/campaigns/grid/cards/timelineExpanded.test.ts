import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture } from '../data/campaignsPageData';
import { TIMELINE_CARD } from './campaignsCards';
import { useTimelineExpandedModel } from './timelineExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: TIMELINE_CARD.card,
    page: 'campaigns',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useTimelineExpandedModel', () => {
  it('builds a gantt graph-explorer model from campaign schedule', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useTimelineExpandedModel(ctx('full')), { wrapper });
    expect(result.current.graph?.kind).toBe('gantt');
    expect(result.current.metrics.length).toBeGreaterThan(0);
    expect(result.current.zeroLine).toBeTruthy();
  });

  it('hides write actions at summary visibility', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useTimelineExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.headerActions ?? []).toHaveLength(0);
  });
});
