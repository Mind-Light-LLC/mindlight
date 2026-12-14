import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture } from '../data/campaignsPageData';
import { CASE_CARD } from './campaignsCards';
import { useCaseExpandedModel } from './caseExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: CASE_CARD.card,
    page: 'campaigns',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useCaseExpandedModel', () => {
  it('builds a creator-studio model from campaign case data', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useCaseExpandedModel(ctx('full')), { wrapper });
    expect(result.current.fields.length).toBeGreaterThan(0);
    expect(result.current.preview.title).toBeTruthy();
    expect(result.current.zeroLine).toBeTruthy();
  });

  it('omits editing actions at summary visibility', () => {
    const data = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(CampaignsPageDataValue, { value: data }, children);
    const { result } = renderHook(() => useCaseExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.headerActions ?? []).toHaveLength(0);
  });
});
