import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { teamPageFixture } from '../data/teamPageFixture';
import { LEADERSHIP_CARD } from './coreCards';
import { useLeadershipExpandedModel } from './leadershipExpanded';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: LEADERSHIP_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = teamPageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(TeamPageDataValue, { value: data, children });

describe('leadershipExpanded', () => {
  it('returns leadership seats with humanized sources and hides officer names at summary', () => {
    const { result } = renderHook(() => useLeadershipExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.headline).toBe('2 of 2');
    expect(result.current.items).toHaveLength(2);

    const summary = renderHook(() => useLeadershipExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.items.every((i) => i.sub !== 'Maya Ortiz')).toBe(true);
  });
});
