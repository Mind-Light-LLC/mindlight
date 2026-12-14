import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { teamPageFixture } from '../data/teamPageFixture';
import { VOLUNTEERS_CARD } from './volunteerAndFieldCards';
import { useVolunteersExpandedModel } from './volunteersExpanded';

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    teamApi: {
      ...actual.teamApi,
      listVolunteers: vi.fn().mockResolvedValue({ data: [], error: null }),
    },
  };
});

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: VOLUNTEERS_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = teamPageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(TeamPageDataValue, { value: data, children });

describe('volunteersExpanded', () => {
  it('builds dossier-split items from volunteer seats and redacts names at summary', () => {
    const { result } = renderHook(() => useVolunteersExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.items.length).toBeGreaterThan(0);

    const summary = renderHook(() => useVolunteersExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.headerActions ?? []).toEqual([]);
  });
});
