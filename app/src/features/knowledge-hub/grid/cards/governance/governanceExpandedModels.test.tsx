import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  listMemoryEntries: vi.fn(),
  loadRoutes: vi.fn(),
  hubUpdateMemoryEntry: vi.fn(),
  hubForgetMemory: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    intelligenceApi: {
      ...actual.intelligenceApi,
      listMemoryEntries: (...args: unknown[]) => apiMocks.listMemoryEntries(...args),
    },
    capabilityRoutesApi: {
      ...actual.capabilityRoutesApi,
      load: (...args: unknown[]) => apiMocks.loadRoutes(...args),
    },
  };
});
vi.mock('../../../hubMutations', () => ({
  hubUpdateMemoryEntry: (...args: unknown[]) => apiMocks.hubUpdateMemoryEntry(...args),
  hubForgetMemory: (...args: unknown[]) => apiMocks.hubForgetMemory(...args),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ nonprofitId: 'np-1', isAdminOrFounder: true }),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' } }),
}));

import type { ExpandedStencilContext } from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import { HOUSE_RULES_CARD, PHIL_WANTS_TO_SAVE_CARD } from './governanceCards';
import { useConfirmExpandedModel, useHouseRulesExpandedModel } from './governanceExpandedModels';

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const data: MemoryPageData = {
    org: { state: 'ready', value: { name: 'Harbor Org' }, retry: vi.fn() },
    programs: { state: 'ready', value: [], retry: vi.fn() },
    team: {
      state: 'ready',
      value: [{ id: 'tm-1', profile_id: 'u-1', full_name: 'Ana Ruiz', role: 'admin' }],
      retry: vi.fn(),
    },
    edit: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
  };
  return {
    data,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>
        <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
      </QueryClientProvider>
    ),
  };
}

describe('governanceExpandedModels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.loadRoutes.mockResolvedValue({ data: null, error: null });
    apiMocks.hubUpdateMemoryEntry.mockResolvedValue(undefined);
    apiMocks.hubForgetMemory.mockResolvedValue(undefined);
  });

  it('builds confirm action-queue with provenance and confirm prompts', async () => {
    apiMocks.listMemoryEntries.mockResolvedValue({
      data: [
        {
          id: 'c-1',
          status: 'candidate',
          content: 'Mobile pantry runs Saturdays.',
          provided_or_inferred: 'inferred',
        },
      ],
      error: null,
    });
    const { wrapper } = makeWrapper();
    const ctx: ExpandedStencilContext = {
      card: PHIL_WANTS_TO_SAVE_CARD.card,
      page: 'home',
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
      onDataMutated: vi.fn(),
    };
    const { result } = renderHook(() => useConfirmExpandedModel(ctx), { wrapper });
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    expect(result.current.rows[0]?.secondary).toContain('Inferred by Phil');
    expect(result.current.rows[0]?.actions[0]?.confirm?.confirmLabel).toBe('Confirm save');

    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'save', itemId: 'c-1' });
    });
    expect(apiMocks.hubUpdateMemoryEntry).toHaveBeenCalledTimes(1);
  });

  it('builds house rules creator-studio and respects summary mode', async () => {
    apiMocks.listMemoryEntries.mockResolvedValue({
      data: [
        {
          id: 'w-1',
          status: 'approved',
          memory_type: 'working',
          content: 'Say neighbors, not clients.',
        },
      ],
      error: null,
    });
    const { wrapper } = makeWrapper();
    const ctx: ExpandedStencilContext = {
      card: HOUSE_RULES_CARD.card,
      page: 'home',
      visibility: 'summary',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    const { result } = renderHook(() => useHouseRulesExpandedModel(ctx), { wrapper });
    await waitFor(() => expect(result.current.loading).toBeFalsy());
    expect(result.current.preview.subtitle).toContain('Summary view');
  });
});
