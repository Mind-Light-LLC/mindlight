import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { teamPageFixture } from '../data/teamPageFixture';
import { FIELD_REPORTS_CARD } from './volunteerAndFieldCards';
import { useFieldReportsExpandedModel } from './fieldReportsExpanded';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: FIELD_REPORTS_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = teamPageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(TeamPageDataValue, { value: data, children });

describe('fieldReportsExpanded', () => {
  it('builds action-queue rows for pending field proposals and hides actions at summary', () => {
    const { result } = renderHook(() => useFieldReportsExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.rows.length).toBeGreaterThan(0);

    const summary = renderHook(() => useFieldReportsExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.rows.every((r) => (r.actions ?? []).length === 0)).toBe(true);
  });
});
