import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture } from '../data/campaignsPageData';
import { QUIET_PHASE_CARD } from './campaignsCards';
import { useQuietPhaseExpandedModel } from './quietPhaseExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: QUIET_PHASE_CARD.card,
    page: 'campaigns',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useQuietPhaseExpandedModel', () => {
  it('builds an action-queue model with quiet-phase KPIs', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useQuietPhaseExpandedModel(ctx('full')), { wrapper });
    expect(result.current.kpis.length).toBeGreaterThan(0);
    expect(result.current.zeroLine).toBeTruthy();
  });

  it('redacts prospect actions at summary visibility', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useQuietPhaseExpandedModel(ctx('summary')), { wrapper });
    expect((result.current.headerActions ?? []).every((a) => !a.confirm)).toBe(true);
    expect(result.current.rows.every((r) => r.actions.length === 0)).toBe(true);
  });
});
