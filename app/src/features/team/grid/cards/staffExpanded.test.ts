import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { teamPageFixture } from '../data/teamPageFixture';
import { STAFF_CARD } from './coreCards';
import { useStaffExpandedModel } from './staffExpanded';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: STAFF_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = teamPageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(TeamPageDataValue, { value: data, children });

describe('staffExpanded', () => {
  it('builds creator-studio roster and invite fields and hides primary write at summary', () => {
    const { result } = renderHook(() => useStaffExpandedModel(ctx('full')), { wrapper: wrap() });
    expect(result.current.fields.length).toBeGreaterThan(0);
    expect(result.current.preview).toBeTruthy();

    const summary = renderHook(() => useStaffExpandedModel(ctx('summary')), { wrapper: wrap() });
    expect(summary.result.current.primaryAction).toBeUndefined();
  });
});
