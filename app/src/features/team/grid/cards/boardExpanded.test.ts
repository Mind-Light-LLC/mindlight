import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { teamPageFixture } from '../data/teamPageFixture';
import { BOARD_CARD } from './coreCards';
import { useBoardExpandedModel } from './boardExpanded';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: BOARD_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = teamPageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(TeamPageDataValue, { value: data, children });

describe('boardExpanded', () => {
  it('builds dossier-split items from board tasks and work items and redacts at summary', () => {
    const { result } = renderHook(() => useBoardExpandedModel(ctx('full')), { wrapper: wrap() });
    expect(result.current.items.length).toBeGreaterThan(0);
    expect(result.current.selectedId).toBeTruthy();

    const summary = renderHook(() => useBoardExpandedModel(ctx('summary')), { wrapper: wrap() });
    expect(summary.result.current.headerActions ?? []).toEqual([]);
  });
});
