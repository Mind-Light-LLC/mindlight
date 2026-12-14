// @vitest-environment jsdom
import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import type { PortfolioData } from '../../../workspace-v2/hooks/usePortfolioData';
import type { AnswerLibraryEntry } from '../../../workspace-v2/portfolio/answerLibraryModel';
import { GrantsPageDataValue, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { libraryCard } from './libraryCard';
import { useLibraryExpandedModel } from './libraryExpanded';

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  const current: AnswerLibraryEntry[] = [
    {
      id: 'ans-1',
      label: 'Mission Statement',
      text: 'Serving youth across the county.',
      supersededAt: null,
      supersedeKind: null,
      wordCount: 5,
      reuseCount: 3,
    },
  ];
  return {
    nonprofitId: 'np-1',
    applications: [],
    roster: [],
    milestones: [],
    library: { current, history: [] },
    viewer: { canSignOff: true },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: {
      applications: [],
      roster: [],
      loading: false,
      applicationsError: null,
      rosterError: null,
      refetch: vi.fn(),
    } as unknown as PortfolioData,
    retry: vi.fn(),
  };
}

function makeCtx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: libraryCard.card,
    page: 'grants',
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useLibraryExpandedModel', () => {
  it('maps approved answers into gallery items and redacts labels at summary', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData() }, children);
    const { result } = renderHook(() => useLibraryExpandedModel(makeCtx('full')), { wrapper });
    expect(result.current.items[0]?.title).toBe('Mission Statement');
    const { result: sum } = renderHook(() => useLibraryExpandedModel(makeCtx('summary')), {
      wrapper,
    });
    expect(sum.current.items[0]?.title).toBe('Approved answer 1');
  });
});
