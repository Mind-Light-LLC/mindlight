import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW } from '../data/eventsPageFixture';
import { CALENDAR_CARD, EventsCardDoorsProvider } from './primaryCards';
import { useCalendarExpandedModel } from './calendarExpanded';

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ events: [], rsvps: [], tickets: [], volunteers: [] }),
}));

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: CALENDAR_CARD.card,
    page: 'events',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useCalendarExpandedModel', () => {
  it('builds a 7-day calendar-matrix model across events and grants', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useCalendarExpandedModel(ctx('full')), { wrapper });
    expect(result.current.columns).toHaveLength(7);
    expect(result.current.lens?.chips.map((c) => c.id)).toEqual([
      'all',
      'event',
      'grant',
      'finance',
    ]);
  });

  it('generalizes entry titles at summary visibility', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useCalendarExpandedModel(ctx('summary')), { wrapper });
    const titles = result.current.columns.flatMap((c) => c.events.map((e) => e.title));
    expect(titles.some((t) => t.includes('Spring Apprentice'))).toBe(false);
  });
});
