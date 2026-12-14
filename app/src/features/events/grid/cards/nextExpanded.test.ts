import * as React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW } from '../data/eventsPageFixture';
import { EventsCardDoorsProvider, NEXT_EVENT_CARD } from './primaryCards';
import { useNextExpandedModel } from './nextExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: NEXT_EVENT_CARD.card,
    page: 'events',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useNextExpandedModel', () => {
  it('builds a creator-studio model with event presets and preview', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useNextExpandedModel(ctx('full')), { wrapper });
    expect(result.current.fields.length).toBe(3);
    expect(result.current.preview.title).toContain('Spring Apprentice');
  });

  it('redacts event titles at summary visibility', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useNextExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.preview.title).not.toContain('Spring Apprentice');
  });
});
