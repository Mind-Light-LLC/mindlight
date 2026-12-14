import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW } from '../data/eventsPageFixture';
import { EventsCardDoorsProvider } from './primaryCards';
import { ATTENDANCE_CARD } from './operationsCards';
import { useAttendanceExpandedModel } from './attendanceExpanded';

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ events: [], rsvps: [], tickets: [], volunteers: [] }),
}));
vi.mock('../../useCanManageEvent', () => ({ useCanManageEvent: () => true }));

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: ATTENDANCE_CARD.card,
    page: 'events',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useAttendanceExpandedModel', () => {
  it('builds an action-queue model with arrival KPIs', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useAttendanceExpandedModel(ctx('full')), { wrapper });
    expect(result.current.kpis.length).toBe(3);
    expect(result.current.rows.length).toBeGreaterThan(0);
  });

  it('redacts guest names and header actions at summary visibility', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useAttendanceExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.headerActions ?? []).toHaveLength(0);
    expect(result.current.rows.every((r) => r.actions.length === 0)).toBe(true);
  });
});
