import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW, paidSeats, SHOWCASE } from '../data/eventsPageFixture';
import { EventsCardDoorsProvider, TICKETING_CARD } from './primaryCards';
import { useTicketingExpandedModel } from './ticketingExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: TICKETING_CARD.card,
    page: 'events',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useTicketingExpandedModel', () => {
  it('builds a stacked-bars graph-explorer model from ticket tiers', () => {
    const data = eventsPageFixture({ tickets: paidSeats(SHOWCASE, 'type-general', 6) });
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useTicketingExpandedModel(ctx('full')), { wrapper });
    expect(result.current.graph?.kind).toBe('bars');
    expect(result.current.metrics.length).toBe(3);
  });

  it('redacts event titles and tier names at summary visibility', () => {
    const data = eventsPageFixture({ tickets: paidSeats(SHOWCASE, 'type-general', 6) });
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useTicketingExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.headerActions ?? []).toHaveLength(0);
    expect(result.current.callout.note).not.toContain('Spring Apprentice');
  });
});
