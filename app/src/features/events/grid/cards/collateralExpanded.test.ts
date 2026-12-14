import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW } from '../data/eventsPageFixture';
import { EventsCardDoorsProvider } from './primaryCards';
import { COLLATERAL_CARD } from './operationsCards';
import { useCollateralExpandedModel } from './collateralExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: COLLATERAL_CARD.card,
    page: 'events',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useCollateralExpandedModel', () => {
  it('builds a 4-piece media-gallery model with letterhead status', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useCollateralExpandedModel(ctx('full')), { wrapper });
    expect(result.current.items).toHaveLength(4);
    expect(result.current.statusPill).toBe('Letterhead ready');
  });

  it('redacts event titles and EIN at summary visibility', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useCollateralExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.headerActions ?? []).toHaveLength(0);
    expect(result.current.items.every((item) => !item.meta.includes('95-0000000'))).toBe(true);
  });
});
