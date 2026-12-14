// @vitest-environment jsdom
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilGrantPlaybookRow } from '@api';
import type { ExpandedStencilContext } from '@features/widgets';
import type { PortfolioData } from '../../../workspace-v2/hooks/usePortfolioData';
import { GrantsPageDataValue, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { playbooksCard } from './playbooksCard';
import { usePlaybooksExpandedModel } from './playbooksExpanded';

vi.mock('@api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@api')>();
  const rows: PhilGrantPlaybookRow[] = [
    {
      id: 'pb-1',
      slug: 'ca-foundations',
      version: 2,
      title: 'California Foundation Guide',
      body: 'Confirm budget alignment before submission.',
      is_active: true,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-06-01T00:00:00Z',
    },
  ];
  return { ...real, listActiveGrantPlaybooks: vi.fn().mockResolvedValue(rows) };
});

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  return {
    nonprofitId: 'np-1',
    applications: [],
    roster: [],
    milestones: [],
    library: { current: [], history: [] },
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

describe('usePlaybooksExpandedModel', () => {
  it('loads active grant playbooks into dossier items', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ctx: ExpandedStencilContext = {
      card: playbooksCard.card,
      page: 'grants',
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(GrantsPageDataValue, { value: makeData() }, children),
      );
    const { result } = renderHook(() => usePlaybooksExpandedModel(ctx), { wrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.items[0]?.title).toBe('California Foundation Guide');
  });
});
