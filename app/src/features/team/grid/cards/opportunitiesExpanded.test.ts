import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { teamPageFixture } from '../data/teamPageFixture';
import { OPPORTUNITIES_CARD } from './volunteerAndFieldCards';
import { useOpportunitiesExpandedModel } from './opportunitiesExpanded';

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    teamApi: {
      ...actual.teamApi,
      listOpportunities: vi.fn().mockResolvedValue({ data: [], error: null }),
    },
  };
});

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: OPPORTUNITIES_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = teamPageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(TeamPageDataValue, { value: data, children });

describe('opportunitiesExpanded', () => {
  it('builds creator-studio model for volunteer shifts and disables writes at summary', () => {
    const { result } = renderHook(() => useOpportunitiesExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.zeroLine).toBeTruthy();

    const summary = renderHook(() => useOpportunitiesExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.primaryAction).toBeUndefined();
  });
});
