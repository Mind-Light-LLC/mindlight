import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { teamPageFixture } from '../data/teamPageFixture';
import { ROUTING_CARD } from './coreCards';
import { useRoutingExpandedModel } from './routingExpanded';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: ROUTING_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = teamPageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(TeamPageDataValue, { value: data, children });

describe('routingExpanded', () => {
  it('builds kanban-board columns from capability routes and hides write actions at summary', () => {
    const { result } = renderHook(() => useRoutingExpandedModel(ctx('full')), { wrapper: wrap() });
    expect(result.current.lanes.length).toBeGreaterThan(0);

    const summary = renderHook(() => useRoutingExpandedModel(ctx('summary')), { wrapper: wrap() });
    expect((summary.result.current.headerActions ?? []).every((a) => !a.confirm)).toBe(true);
  });
});
