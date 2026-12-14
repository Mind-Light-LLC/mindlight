import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const LONG_STRESS =
  'Greater Sacramento Valley Community Food Security and Housing Coalition Annual Strategic Initiative';

const apiMocks = vi.hoisted(() => ({
  queryWorkspaceGrants: vi.fn(),
  listAspirations: vi.fn(),
  listMemoryEntries: vi.fn(),
  loadRoutes: vi.fn(),
  useFilesLibrary: vi.fn(),
  hubUpdateMemoryEntry: vi.fn(),
  hubForgetMemory: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    queryWorkspaceGrants: (...args: unknown[]) => apiMocks.queryWorkspaceGrants(...args),
    missionLedger: {
      ...actual.missionLedger,
      listAspirations: (...args: unknown[]) => apiMocks.listAspirations(...args),
    },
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

vi.mock('@features/files', () => ({
  useFilesLibrary: (...args: unknown[]) => apiMocks.useFilesLibrary(...args),
  downloadLibraryFile: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../hubMutations', () => ({
  hubUpdateMemoryEntry: (...args: unknown[]) => apiMocks.hubUpdateMemoryEntry(...args),
  hubForgetMemory: (...args: unknown[]) => apiMocks.hubForgetMemory(...args),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    nonprofitId: 'np-1',
    isAdminOrFounder: true,
    expandedStencilV8Enabled: true,
  }),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' } }),
}));

import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import { MEMORY_CARD_MODULES } from './MemoryCardPage';
import { MemoryPageDataProvider, type MemoryPageData } from './memoryPageData';

function makePageData(): MemoryPageData {
  return {
    org: {
      state: 'ready',
      value: {
        name: LONG_STRESS,
        mission_statement: `${LONG_STRESS} serving families across Northern California.`,
        ein: '990202611',
        founded_year: 2012,
        city: 'Sacramento',
        state: 'CA',
        category: 'Human Services',
        annual_revenue: 12_450_000,
        annual_expenses: 9_800_000,
        people_served_annually: 48_200,
        fiscal_year: 2025,
        updated_at: '2026-11-10T00:00:00Z',
      },
      retry: vi.fn(),
    },
    programs: {
      state: 'ready',
      value: [
        { name: LONG_STRESS, status: 'active', updatedAt: '2026-11-02T00:00:00Z' },
        { name: 'Summer Arts Camp', status: 'ended', updatedAt: null },
      ],
      retry: vi.fn(),
    },
    team: {
      state: 'ready',
      value: [
        {
          id: 't-1',
          profile_id: 'u-1',
          full_name: 'Rosa Tran-Vargas',
          role: 'board_member',
          status: 'active',
        },
        { id: 't-2', profile_id: 'u-2', full_name: 'Kai Ono', role: 'admin', status: 'active' },
      ],
      retry: vi.fn(),
    },
    edit: vi.fn(),
    addFile: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
  };
}

function renderExpanded(
  mod: CardModule,
  overrides: Partial<ExpandedStencilContext> = {},
): ReturnType<typeof render> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ctx: ExpandedStencilContext = {
    card: mod.card,
    page: mod.card.page,
    visibility: 'full',
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
    onDataMutated: vi.fn(),
    ...overrides,
  };
  const wrap = (node: ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <MemoryPageDataProvider value={makePageData()}>{node}</MemoryPageDataProvider>
    </QueryClientProvider>
  );
  if (!mod.expanded) throw new Error(`Card ${mod.card.key} is missing expanded stencil`);
  return render(
    wrap(
      <ExpandedStencilSurface
        stencil={mod.expanded}
        context={ctx}
        title={mod.card.title}
        icon={mod.icon}
        page={mod.card.page}
        motion="settled"
      />,
    ),
  );
}

describe('Memory expanded stencils (9 cards)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.queryWorkspaceGrants.mockResolvedValue({
      data: [
        {
          id: 'g-1',
          title: LONG_STRESS,
          status: 'submitted',
          amountRequested: 1_250_000,
          deadline: '2026-12-01T00:00:00Z',
        },
      ],
      error: null,
    });
    apiMocks.listAspirations.mockResolvedValue({
      data: [
        { id: 'a-1', title: LONG_STRESS, metric: '48,200 meals', description: 'Annual impact' },
      ],
      error: null,
    });
    apiMocks.listMemoryEntries.mockImplementation((_npId: string, opts?: { status?: string }) => {
      if (opts?.status === 'candidate') {
        return Promise.resolve({
          data: [
            {
              id: 'cand-1',
              content: `${LONG_STRESS} expanded mobile pantry hours to Saturdays.`,
              status: 'candidate',
              provided_or_inferred: 'inferred',
              structured_payload: { channel: 'sms', actor_name: 'Rosa Tran' },
              created_at: '2026-11-12T00:00:00Z',
            },
          ],
          error: null,
        });
      }
      return Promise.resolve({
        data: [
          {
            id: 'rule-1',
            content: 'Always say neighbors instead of clients in donor and grant copy.',
            status: 'approved',
            category: 'preference',
            structured_payload: { facet: 'working', active: true },
          },
          {
            id: 'story-1',
            content: 'Community garden delivered 2,400 pounds of produce this autumn.',
            status: 'approved',
            category: 'impact',
            structured_payload: { facet: 'impact' },
          },
        ],
        error: null,
      });
    });
    apiMocks.loadRoutes.mockResolvedValue({ data: null, error: null });
    apiMocks.useFilesLibrary.mockReturnValue({
      grouped: {
        disciplines: [
          {
            discipline: 'governance',
            folders: [
              {
                folder: 'Root',
                items: [
                  {
                    id: 'f-1',
                    title: `${LONG_STRESS} 501(c)(3) Determination Letter.pdf`,
                    discipline: 'governance',
                    mimeType: 'application/pdf',
                    createdAt: '2026-11-01T00:00:00Z',
                  },
                ],
              },
            ],
          },
        ],
        unfiled: [],
      },
      loading: false,
      error: null,
      refresh: vi.fn(),
    });
  });

  it('migrated all 9 Memory CardModules to stencil + expanded with no Popup or Face', () => {
    expect(MEMORY_CARD_MODULES).toHaveLength(9);
    for (const mod of MEMORY_CARD_MODULES) {
      expect(mod.stencil).toBeDefined();
      expect(mod.expanded).toBeDefined();
      expect('Popup' in mod && mod.Popup).toBeFalsy();
      expect('Face' in mod && mod.Face).toBeFalsy();
    }
  });

  it.each(MEMORY_CARD_MODULES.map((m) => [m.card.key, m] as const))(
    'renders %s through ExpandedStencilSurface with zero bubble overflow on stress strings',
    async (_key, mod) => {
      const { container } = renderExpanded(mod);
      await waitFor(() => {
        expect(screen.queryByLabelText('Loading')).toBeNull();
      });
      expect(screen.getByTestId('expanded-stencil-card')).toBeInTheDocument();
      assertZeroBubbleOverflow(container);
    },
  );

  it('requires explicit human confirmation on confirm card before calling hubUpdateMemoryEntry', async () => {
    const confirmMod = MEMORY_CARD_MODULES.find((m) => m.card.key === 'confirm')!;
    apiMocks.hubUpdateMemoryEntry.mockResolvedValue(undefined);
    renderExpanded(confirmMod);

    const saveBtn = await screen.findByRole('button', { name: 'Save' });
    fireEvent.click(saveBtn);
    expect(apiMocks.hubUpdateMemoryEntry).not.toHaveBeenCalled();

    const confirmBtn = await screen.findByRole('button', { name: 'Confirm save' });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(apiMocks.hubUpdateMemoryEntry).toHaveBeenCalledTimes(1);
    });
  });

  it('hides candidate text in summary visibility on confirm card', async () => {
    const confirmMod = MEMORY_CARD_MODULES.find((m) => m.card.key === 'confirm')!;
    renderExpanded(confirmMod, { visibility: 'summary' });
    await waitFor(() => {
      expect(screen.queryByLabelText('Loading')).toBeNull();
    });
    expect(screen.queryByText(/mobile pantry hours/i)).toBeNull();
  });
});
