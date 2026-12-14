import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  listMemoryEntries: vi.fn(),
  updateMemoryEntry: vi.fn(),
  loadRoutes: vi.fn(),
}));
const mutationMocks = vi.hoisted(() => ({
  hubUpdateMemoryEntry: vi.fn(),
  hubForgetMemory: vi.fn(),
}));
const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
const wsState = vi.hoisted(() => ({
  nonprofitId: 'np-1' as string | undefined,
  isAdminOrFounder: true,
}));
const authState = vi.hoisted(() => ({
  user: { id: 'u-1' } as { id?: string } | null,
}));

vi.mock('@api', async (importOriginal: () => Promise<Record<string, unknown>>) => {
  const actual = await importOriginal();
  return {
    ...actual,
    intelligenceApi: {
      listMemoryEntries: (...args: unknown[]) => apiMocks.listMemoryEntries(...args),
      updateMemoryEntry: (...args: unknown[]) => apiMocks.updateMemoryEntry(...args),
    },
    capabilityRoutesApi: {
      load: (...args: unknown[]) => apiMocks.loadRoutes(...args),
    },
  };
});

vi.mock('../../../hubMutations', () => ({
  hubUpdateMemoryEntry: (...args: unknown[]) => mutationMocks.hubUpdateMemoryEntry(...args),
  hubForgetMemory: (...args: unknown[]) => mutationMocks.hubForgetMemory(...args),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMocks,
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => wsState,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authState,
}));

import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import {
  CONFIRM_EMPTY_MESSAGE,
  HOUSE_RULES_EMPTY_MESSAGE,
  candidateCardState,
  filterCandidateMemories,
  filterWorkingRules,
  formatCapabilityLabel,
  houseRulesFace,
  useCandidateMemories,
  useHouseRulesData,
} from './governanceModel';

function makeWrapper(pageOver: Partial<MemoryPageData> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const pageData: MemoryPageData = {
    org: { state: 'ready', value: null, retry: vi.fn() },
    programs: { state: 'ready', value: [], retry: vi.fn() },
    team: {
      state: 'ready',
      value: [
        { id: 'tm-1', profile_id: 'u-1', full_name: 'Ana Ruiz', role: 'admin' },
        { id: 'tm-2', profile_id: 'u-2', full_name: 'Sam Lee', role: 'staff' },
      ],
      retry: vi.fn(),
    },
    edit: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
    ...pageOver,
  };
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(MemoryPageDataProvider, { value: pageData } as never, children),
    );
  };
}

describe('governanceModel pure helpers', () => {
  it('filters candidate memories and working rules cleanly', () => {
    expect(
      filterCandidateMemories([
        { id: 'c1', status: 'candidate', content: 'We serve 200 youth.' },
        { id: 'c2', content: 'Default status is candidate.' },
        { id: 'c3', status: 'approved', content: 'Already approved.' },
        { id: 'c4', status: 'candidate', content: '   ' },
        { id: '', status: 'candidate', content: 'No id' },
      ]),
    ).toHaveLength(2);

    expect(
      filterWorkingRules([
        { id: 'w1', status: 'approved', memory_type: 'working', content: 'Never say clients.' },
        { id: 'w2', status: 'active', content: 'Always use plain words.' },
        { id: 'w3', status: 'candidate', memory_type: 'working', content: 'Unconfirmed.' },
        { id: 'w4', status: 'forgotten', memory_type: 'working', content: 'Removed.' },
        { id: 'w5', status: 'superseded', memory_type: 'working', content: 'Old.' },
        { id: 'w6', status: 'approved', memory_type: 'org', content: 'Founded in 2014.' },
        { id: 'w7', status: 'approved', memory_type: 'working', content: '  ' },
      ]).map((e) => e.id),
    ).toEqual(['w1', 'w2']);
  });

  it('formats capability labels, houseRulesFace, and candidateCardState', () => {
    expect(formatCapabilityLabel('grants')).toBe('Grants');
    expect(formatCapabilityLabel('grant_reports')).toBe('Grant reports');
    expect(formatCapabilityLabel('   ')).toBe('Routing');

    expect(houseRulesFace([], [])).toBeNull();
    expect(houseRulesFace([{ id: 'w1', content: '   ' }], [])).toBeNull();
    expect(
      houseRulesFace(
        [{ id: 'w1', content: 'Use neighbors instead of clients.' }],
        [{ key: 'grants', text: 'Route grants to Ana.' }],
      ),
    ).toEqual({ firstRule: 'Use neighbors instead of clients.', total: 2 });
    expect(houseRulesFace([], [{ key: 'grants', text: 'Route grants to Ana.' }])).toEqual({
      firstRule: 'Route grants to Ana.',
      total: 1,
    });

    const retry = vi.fn();
    expect(candidateCardState({ state: 'loading', value: [], retry })).toEqual({
      status: 'loading',
    });
    expect(candidateCardState({ state: 'failed', value: [], retry })).toEqual({
      status: 'error',
      retry,
    });
    const empty = candidateCardState({ state: 'ready', value: [], retry });
    expect(empty).toMatchObject({
      status: 'empty',
      title: 'Nothing for Phil to save',
      message: CONFIRM_EMPTY_MESSAGE,
    });
    if (empty.status !== 'empty') throw new Error('expected an empty confirm card');
    expect(empty.action.label).toBe('Open Phil');
    expect(typeof empty.action.onClick).toBe('function');
    expect(
      candidateCardState({ state: 'ready', value: [{ id: '1', content: 'Note' }], retry }),
    ).toEqual({ status: 'ready' });
    expect(HOUSE_RULES_EMPTY_MESSAGE).toContain('not set yet');
  });
});

describe('governanceModel hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wsState.nonprofitId = 'np-1';
    wsState.isAdminOrFounder = true;
    authState.user = { id: 'u-1' };
    apiMocks.listMemoryEntries.mockResolvedValue({ data: [], error: null });
    apiMocks.updateMemoryEntry.mockResolvedValue({ data: { id: 'r-1' }, error: null });
    apiMocks.loadRoutes.mockResolvedValue({ data: null, error: null });
    mutationMocks.hubUpdateMemoryEntry.mockImplementation(
      async (p: { reload: () => Promise<void> }) => {
        await p.reload();
      },
    );
    mutationMocks.hubForgetMemory.mockImplementation(async (p: { reload: () => Promise<void> }) => {
      await p.reload();
    });
  });

  it('loads candidates and handles Save and Skip with receipt toasts and errors', async () => {
    apiMocks.listMemoryEntries.mockResolvedValue({
      data: [{ id: 'cand-1', status: 'candidate', content: 'Board meets monthly.' }],
      error: null,
    });
    const { result } = renderHook(() => useCandidateMemories(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.read.state).toBe('ready'));
    expect(result.current.read.value).toHaveLength(1);
    expect(apiMocks.listMemoryEntries).toHaveBeenCalledWith('np-1', {
      assistantKey: 'phil',
      status: 'candidate',
      limit: 100,
    });

    await act(async () => {
      await result.current.saveCandidate('cand-1');
    });
    expect(mutationMocks.hubUpdateMemoryEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'cand-1',
        payload: { status: 'approved', approved_by: 'u-1' },
        nonprofitId: 'np-1',
        currentUserId: 'u-1',
      }),
    );
    expect(toastMocks.success).toHaveBeenCalledWith('Saved to your organization memory.');

    await act(async () => {
      await result.current.skipCandidate('cand-1');
    });
    expect(mutationMocks.hubForgetMemory).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'cand-1' }),
    );
    expect(toastMocks.success).toHaveBeenCalledWith('Skipped.');

    mutationMocks.hubUpdateMemoryEntry.mockRejectedValueOnce(new Error('save failed'));
    mutationMocks.hubForgetMemory.mockRejectedValueOnce(new Error('skip failed'));

    await act(async () => {
      await result.current.saveCandidate('cand-1');
    });
    expect(toastMocks.error).toHaveBeenCalledWith('Could not save this note. Nothing was changed.');

    await act(async () => {
      await result.current.skipCandidate('cand-1');
    });
    expect(toastMocks.error).toHaveBeenCalledWith('Could not skip this note. Nothing was changed.');

    let blankResult = true;
    await act(async () => {
      blankResult = await result.current.editAndSaveCandidate('cand-1', '   ');
    });
    expect(blankResult).toBe(false);
    expect(toastMocks.error).toHaveBeenCalledWith('Enter note text before saving.');

    let editedResult = false;
    await act(async () => {
      editedResult = await result.current.editAndSaveCandidate(
        'cand-1',
        'Board meets every second Tuesday.',
      );
    });
    expect(editedResult).toBe(true);
    expect(mutationMocks.hubUpdateMemoryEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'cand-1',
        payload: {
          content: 'Board meets every second Tuesday.',
          status: 'approved',
          approved_by: 'u-1',
        },
      }),
    );
  });

  it('handles failed candidate query, retry, and missing nonprofitId', async () => {
    apiMocks.listMemoryEntries.mockResolvedValueOnce({ data: null, error: new Error('down') });
    const { result } = renderHook(() => useCandidateMemories(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.read.state).toBe('failed'));

    apiMocks.listMemoryEntries.mockResolvedValueOnce({ data: [], error: null });
    act(() => {
      result.current.read.retry();
    });
    await waitFor(() => expect(result.current.read.state).toBe('ready'));

    wsState.nonprofitId = '';
    authState.user = null;
    const emptyOrg = renderHook(() => useCandidateMemories(), { wrapper: makeWrapper() });
    expect(emptyOrg.result.current.read.state).toBe('ready');
    expect(emptyOrg.result.current.read.value).toEqual([]);
  });

  it('loads house rules, formats routing rules, and handles Forget with receipt toasts', async () => {
    apiMocks.listMemoryEntries.mockResolvedValue({
      data: [
        { id: 'r-1', status: 'approved', memory_type: 'working', content: 'Avoid jargon.' },
        { id: 'r-2', status: 'candidate', memory_type: 'working', content: 'Draft rule.' },
      ],
      error: null,
    });
    apiMocks.loadRoutes.mockResolvedValue({
      data: {
        positions: [{ id: 'pos-1', title: 'Executive Director' }],
        assignments: [{ position_id: 'pos-1', team_member_id: 'tm-1', status: 'active' }],
        routes: [
          {
            nonprofit_id: 'np-1',
            capability_key: 'grants',
            owner_position_id: null,
            approver_position_id: 'pos-1',
            escalation_position_id: null,
            backup_position_id: null,
            status: 'active',
            metadata: {},
          },
        ],
      },
      error: null,
    });

    const { result } = renderHook(() => useHouseRulesData(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.read.state).toBe('ready'));
    expect(result.current.workingRules.map((r) => r.id)).toEqual(['r-1']);
    expect(result.current.routingRules).toHaveLength(1);
    expect(result.current.routingRules[0]?.text).toContain('Ana Ruiz');
    expect(result.current.canManage).toBe(true);

    await act(async () => {
      await result.current.forgetRule('r-1');
    });
    expect(mutationMocks.hubForgetMemory).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r-1' }),
    );
    expect(toastMocks.success).toHaveBeenCalledWith('House rule forgotten.');

    await act(async () => {
      await result.current.toggleRuleActive({ id: 'r-1', content: 'Avoid jargon.' });
    });
    expect(apiMocks.updateMemoryEntry).toHaveBeenCalledWith(
      'r-1',
      expect.objectContaining({ status: 'inactive' }),
    );
    expect(result.current.pausedIds.has('r-1')).toBe(true);

    mutationMocks.hubForgetMemory.mockRejectedValueOnce(new Error('forget failed'));
    await act(async () => {
      await result.current.forgetRule('r-1');
    });
    expect(toastMocks.error).toHaveBeenCalledWith(
      'Could not forget this rule. Nothing was changed.',
    );

    apiMocks.loadRoutes.mockResolvedValueOnce({ data: null, error: new Error('routing failed') });
    const failedHook = renderHook(() => useHouseRulesData(), { wrapper: makeWrapper() });
    await waitFor(() => expect(failedHook.result.current.read.state).toBe('failed'));
    apiMocks.loadRoutes.mockResolvedValueOnce({ data: null, error: null });
    act(() => {
      failedHook.result.current.read.retry();
    });
    await waitFor(() => expect(failedHook.result.current.read.state).toBe('ready'));

    wsState.nonprofitId = '';
    wsState.isAdminOrFounder = false;
    const disabledHook = renderHook(() => useHouseRulesData(), { wrapper: makeWrapper() });
    expect(disabledHook.result.current.read.state).toBe('ready');
    expect(disabledHook.result.current.canManage).toBe(false);
  });
});
