import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { GrantApplicationMilestone } from '@api';

vi.mock('@api', () => ({ grantsApi: { listKnowledgeBase: vi.fn() } }));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: vi.fn() }));
vi.mock('../../hooks/useAllGrantMilestones', () => ({ useAllGrantMilestones: vi.fn() }));
vi.mock('../../workspace-v2/hooks/usePortfolioData', () => ({ usePortfolioData: vi.fn() }));

import { grantsApi } from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useAllGrantMilestones } from '../../hooks/useAllGrantMilestones';
import { usePortfolioData } from '../../workspace-v2/hooks/usePortfolioData';
import type {
  EnrichedApplicationRow,
  PortfolioData,
  RosterRow,
} from '../../workspace-v2/hooks/usePortfolioData';
import {
  GrantsPageDataProvider,
  GrantsPageDataValue,
  useGrantsPageData,
  type GrantsPageData,
} from './GrantsPageDataProvider';

const APPLICATION = { id: 'app-1', status: 'in_progress' } as EnrichedApplicationRow;
const MEMBER = { id: 'team-1', full_name: 'Maria Lopez' } as RosterRow;
const MILESTONE = { id: 'm-1', application_id: 'app-1', title: 'Budget' } as GrantApplicationMilestone;
const KB_ROWS = [
  { id: 'k1', label: 'Mission', content: 'We serve families.', source_type: 'grant_answer' },
  {
    id: 'k2',
    label: 'Budget',
    content: 'Last year budget.',
    source_type: 'grant_answer',
    superseded_at: '2026-10-01T00:00:00Z',
    supersede_kind: 'superseded',
  },
  { id: 'k3', label: 'Board list', content: 'Not a grant answer.', source_type: 'document' },
];

function portfolioOf(overrides: Partial<PortfolioData> = {}): PortfolioData {
  return {
    applications: [APPLICATION],
    roster: [MEMBER],
    memberTasks: [],
    loading: false,
    error: null,
    applicationsError: null,
    rosterError: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

function milestonesOf(overrides: { loading?: boolean; error?: Error | null } = {}) {
  return {
    milestones: [MILESTONE],
    applicationTitles: {},
    ownerNames: {},
    loading: false,
    error: null,
    ...overrides,
  };
}

function renderPageData() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <GrantsPageDataProvider nonprofitId="np-1">{children}</GrantsPageDataProvider>
    </QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useGrantsPageData(), { wrapper }) };
}

describe('GrantsPageDataProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usePortfolioData).mockReturnValue(portfolioOf());
    vi.mocked(useAllGrantMilestones).mockReturnValue(milestonesOf());
    vi.mocked(useWorkspace).mockReturnValue({ isAdminOrFounder: true });
    vi.mocked(grantsApi.listKnowledgeBase).mockResolvedValue({ data: KB_ROWS, error: null });
  });

  it('hands every card one read of the organization', async () => {
    const { result } = renderPageData();
    await waitFor(() => expect(result.current.reads.library.state).toBe('ready'));

    expect(usePortfolioData).toHaveBeenCalledWith('np-1');
    expect(useAllGrantMilestones).toHaveBeenCalledWith('np-1');
    expect(grantsApi.listKnowledgeBase).toHaveBeenCalledWith('np-1');
    expect(result.current.nonprofitId).toBe('np-1');
    expect(result.current.applications).toEqual([APPLICATION]);
    expect(result.current.roster).toEqual([MEMBER]);
    expect(result.current.milestones).toEqual([MILESTONE]);
    expect(result.current.portfolio.applications).toEqual([APPLICATION]);
    expect(result.current.library.current.map((entry) => entry.id)).toEqual(['k1']);
    expect(result.current.library.history.map((entry) => entry.id)).toEqual(['k2']);
    expect(result.current.viewer.canSignOff).toBe(true);
    expect(result.current.reads).toEqual({
      applications: { state: 'ready', error: null },
      roster: { state: 'ready', error: null },
      milestones: { state: 'ready', error: null },
      library: { state: 'ready', error: null },
    });
  });

  it('keeps each read failure apart, so one card failing leaves the others standing', async () => {
    vi.mocked(usePortfolioData).mockReturnValue(
      portfolioOf({ applications: [], applicationsError: 'apps down', error: 'apps down' }),
    );
    vi.mocked(useAllGrantMilestones).mockReturnValue(
      milestonesOf({ error: new Error('milestones down') }),
    );
    vi.mocked(grantsApi.listKnowledgeBase).mockResolvedValue({
      data: [],
      error: new Error('kb down'),
    });
    const { result } = renderPageData();
    await waitFor(() => expect(result.current.reads.library.state).toBe('failed'));

    expect(result.current.reads.applications).toEqual({ state: 'failed', error: 'apps down' });
    expect(result.current.reads.roster).toEqual({ state: 'ready', error: null });
    expect(result.current.reads.milestones).toEqual({ state: 'failed', error: 'milestones down' });
    expect(result.current.reads.library.error).toBe('Could not read the Answer Library.');
    expect(result.current.library).toEqual({ current: [], history: [] });
  });

  it('says loading while the portfolio reads, never an empty record', () => {
    vi.mocked(usePortfolioData).mockReturnValue(
      portfolioOf({ applications: [], roster: [], loading: true }),
    );
    vi.mocked(useAllGrantMilestones).mockReturnValue(milestonesOf({ loading: true }));
    const { result } = renderPageData();

    expect(result.current.reads.applications.state).toBe('loading');
    expect(result.current.reads.roster.state).toBe('loading');
    expect(result.current.reads.milestones.state).toBe('loading');
    expect(result.current.reads.library.state).toBe('loading');
  });

  it('lets only leadership sign off, as the review stage does today', () => {
    vi.mocked(useWorkspace).mockReturnValue({ isAdminOrFounder: false });
    expect(renderPageData().result.current.viewer.canSignOff).toBe(false);
    vi.mocked(useWorkspace).mockReturnValue({});
    expect(renderPageData().result.current.viewer.canSignOff).toBe(false);
  });

  it('retries every source', async () => {
    const refetch = vi.fn();
    vi.mocked(usePortfolioData).mockReturnValue(portfolioOf({ refetch }));
    const { result, queryClient } = renderPageData();
    await waitFor(() => expect(result.current.reads.library.state).toBe('ready'));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    result.current.retry();

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['grants', 'all-milestones', 'np-1'] });
    await waitFor(() => expect(grantsApi.listKnowledgeBase).toHaveBeenCalledTimes(2));
  });
});

describe('useGrantsPageData', () => {
  it('refuses to run outside a provider', () => {
    // React reports the expected throw through jsdom and the console; keep both quiet.
    const swallow = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', swallow);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useGrantsPageData())).toThrow(/GrantsPageDataProvider/);
    quiet.mockRestore();
    window.removeEventListener('error', swallow);
  });

  it('reads a value built elsewhere, as a preview or a borrowing page does', () => {
    const fixture = { nonprofitId: 'np-fixture' } as GrantsPageData;
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <GrantsPageDataValue value={fixture}>{children}</GrantsPageDataValue>
    );
    const { result } = renderHook(() => useGrantsPageData(), { wrapper });
    expect(result.current).toBe(fixture);
  });
});
