import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  listMemoryEntries: vi.fn(),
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
  nonprofitId: 'np-1',
  isAdminOrFounder: true,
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
  useAuth: () => ({ user: { id: 'u-1' } }),
}));

import {
  CardFace,
  ExpandedStencilSurface,
  type CardDefinition,
  type CardSlot,
  type CardVisibility,
  type ExpandedStencilContext,
} from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import { HOUSE_RULES_CARD, PHIL_WANTS_TO_SAVE_CARD } from './index';

function makePageData(edit = vi.fn()): MemoryPageData {
  return {
    org: { state: 'ready', value: null, retry: vi.fn() },
    programs: { state: 'ready', value: [], retry: vi.fn() },
    team: {
      state: 'ready',
      value: [{ id: 'tm-1', profile_id: 'u-1', full_name: 'Ana Ruiz', role: 'admin' }],
      retry: vi.fn(),
    },
    edit,
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
  };
}

function renderWithProviders(ui: ReactNode, data = makePageData()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (node: ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <MemoryPageDataProvider value={data}>{node}</MemoryPageDataProvider>
    </QueryClientProvider>
  );
  const result = render(wrap(ui));
  return {
    ...result,
    rerender: (nextUi: ReactNode) => result.rerender(wrap(nextUi)),
  };
}

const dummySlot = (card: CardDefinition, visibility: CardVisibility = 'full'): CardSlot => ({
  card,
  visibility,
  savedSize: card.defaultSize,
  size: card.defaultSize,
  sizeClass: card.defaultSize.colSpan > 1 ? 'wide' : '1x1',
  lifted: false,
  controls: {
    arranging: false,
    busy: null,
    handle: null,
    onNextSize: null,
    onCornerDown: null,
  },
});

describe('governanceCards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wsState.nonprofitId = 'np-1';
    wsState.isAdminOrFounder = true;
    apiMocks.listMemoryEntries.mockResolvedValue({ data: [], error: null });
    apiMocks.loadRoutes.mockResolvedValue({ data: null, error: null });
    mutationMocks.hubUpdateMemoryEntry.mockResolvedValue(undefined);
    mutationMocks.hubForgetMemory.mockResolvedValue(undefined);
  });

  it('preserves exact card keys, titles, and empty states for both governance cards', async () => {
    expect(PHIL_WANTS_TO_SAVE_CARD.card.key).toBe('confirm');
    expect(PHIL_WANTS_TO_SAVE_CARD.card.title).toBe('Phil wants to save');
    expect(HOUSE_RULES_CARD.card.key).toBe('rules');
    expect(HOUSE_RULES_CARD.card.title).toBe('House rules');

    const edit = vi.fn();
    const pageData = makePageData(edit);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <MemoryPageDataProvider value={pageData}>{children}</MemoryPageDataProvider>
      </QueryClientProvider>
    );

    const confirmState = renderHook(() => PHIL_WANTS_TO_SAVE_CARD.useCardState(), { wrapper });
    const rulesState = renderHook(() => HOUSE_RULES_CARD.useCardState(), { wrapper });

    await waitFor(() => expect(confirmState.result.current.status).toBe('empty'));
    if (confirmState.result.current.status === 'empty') {
      expect(confirmState.result.current.message).toBe(
        'Nothing waiting to confirm. What Phil hears in Chats waits here until you save it.',
      );
    }

    await waitFor(() => expect(rulesState.result.current.status).toBe('empty'));
    if (rulesState.result.current.status === 'empty') {
      expect(rulesState.result.current.message).toBe(
        'The words your organization uses and avoids, and what Phil must never save, are not set yet.',
      );
      expect(rulesState.result.current.action?.label).toBe('Open Team');
      rulesState.result.current.action?.onClick();
      expect(edit).toHaveBeenCalledWith('team');
    }

    const confirmCtx: ExpandedStencilContext = {
      card: PHIL_WANTS_TO_SAVE_CARD.card,
      page: PHIL_WANTS_TO_SAVE_CARD.card.page,
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    renderWithProviders(
      <>
        <CardFace module={PHIL_WANTS_TO_SAVE_CARD} slot={dummySlot(PHIL_WANTS_TO_SAVE_CARD.card)} />
        <ExpandedStencilSurface
          stencil={PHIL_WANTS_TO_SAVE_CARD.expanded!}
          context={confirmCtx}
          title={PHIL_WANTS_TO_SAVE_CARD.card.title}
          icon={PHIL_WANTS_TO_SAVE_CARD.icon}
          page={PHIL_WANTS_TO_SAVE_CARD.card.page}
          motion="settled"
        />
      </>,
      pageData,
    );
    expect(PHIL_WANTS_TO_SAVE_CARD.stencil?.kind).toBe('actions');
    await waitFor(() =>
      expect(
        screen.getAllByText(
          'Nothing waiting to confirm. What Phil hears in Chats waits here until you save it.',
        ),
      ).toHaveLength(2),
    );
  });

  it('renders actions stencil face without inline writes, opens expanded action-queue at selected item, and runs confirmed Save/Skip', async () => {
    apiMocks.listMemoryEntries.mockResolvedValue({
      data: [
        { id: 'c-1', status: 'candidate', content: 'First heard fact' },
        { id: 'c-2', status: 'candidate', content: 'Second heard fact' },
        { id: 'c-3', status: 'candidate', content: 'Third heard fact' },
      ],
      error: null,
    });

    const openSpy = vi.fn();
    const mkConfirmCtx = (
      item?: string,
      visibility: 'full' | 'summary' = 'full',
    ): ExpandedStencilContext => ({
      card: PHIL_WANTS_TO_SAVE_CARD.card,
      page: PHIL_WANTS_TO_SAVE_CARD.card.page,
      visibility,
      initialFilter: item ? { item } : undefined,
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    });
    const { rerender } = renderWithProviders(
      <>
        <div data-testid="face-wrap">
          <CardFace
            module={PHIL_WANTS_TO_SAVE_CARD}
            slot={dummySlot(PHIL_WANTS_TO_SAVE_CARD.card)}
            open={openSpy}
          />
        </div>
        <div data-testid="popup-wrap">
          <ExpandedStencilSurface
            stencil={PHIL_WANTS_TO_SAVE_CARD.expanded!}
            context={mkConfirmCtx('c-2')}
            title={PHIL_WANTS_TO_SAVE_CARD.card.title}
            icon={PHIL_WANTS_TO_SAVE_CARD.icon}
            page={PHIL_WANTS_TO_SAVE_CARD.card.page}
            motion="settled"
          />
        </div>
      </>,
    );

    const faceWrap = screen.getByTestId('face-wrap');
    expect(await within(faceWrap).findByText('3')).toBeInTheDocument();
    expect(within(faceWrap).getByText('to confirm')).toBeInTheDocument();
    expect(within(faceWrap).queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(within(faceWrap).queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();

    fireEvent.click(within(faceWrap).getByRole('button', { name: /First heard fact/ }));
    expect(openSpy).toHaveBeenCalledWith({ item: 'c-1' });

    const popupWrap = screen.getByTestId('popup-wrap');
    expect(within(popupWrap).getByText('Third heard fact')).toBeInTheDocument();
    expect(within(popupWrap).getByText('Second heard fact')).toBeInTheDocument();

    fireEvent.click(within(popupWrap).getAllByRole('button', { name: 'Save' })[0]!);
    expect(mutationMocks.hubUpdateMemoryEntry).not.toHaveBeenCalled();
    fireEvent.click(within(popupWrap).getByRole('button', { name: 'Confirm save' }));
    await waitFor(() =>
      expect(mutationMocks.hubUpdateMemoryEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'c-2',
          payload: { status: 'approved', approved_by: 'u-1' },
        }),
      ),
    );

    fireEvent.click(within(popupWrap).getAllByRole('button', { name: 'Skip' })[0]!);
    fireEvent.click(within(popupWrap).getByRole('button', { name: 'Confirm skip' }));
    await waitFor(() =>
      expect(mutationMocks.hubForgetMemory).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'c-2' }),
      ),
    );

    rerender(
      <>
        <div data-testid="face-wrap">
          <CardFace
            module={PHIL_WANTS_TO_SAVE_CARD}
            slot={dummySlot(PHIL_WANTS_TO_SAVE_CARD.card, 'summary')}
          />
        </div>
        <div data-testid="popup-wrap">
          <ExpandedStencilSurface
            stencil={PHIL_WANTS_TO_SAVE_CARD.expanded!}
            context={mkConfirmCtx('missing-id', 'summary')}
            title={PHIL_WANTS_TO_SAVE_CARD.card.title}
            icon={PHIL_WANTS_TO_SAVE_CARD.icon}
            page={PHIL_WANTS_TO_SAVE_CARD.card.page}
            motion="settled"
          />
        </div>
      </>,
    );
    expect(within(screen.getByTestId('face-wrap')).getByText('Totals only.')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('face-wrap')).queryByText('First heard fact'),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('popup-wrap')).queryByText('First heard fact'),
    ).not.toBeInTheDocument();
  });

  it('renders House rules figure stencil, summary mode, sanitized routing, admin Forget gating, and Edit in Team', async () => {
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

    const edit = vi.fn();
    const pageData = makePageData(edit);
    const rulesCtx: ExpandedStencilContext = {
      card: HOUSE_RULES_CARD.card,
      page: HOUSE_RULES_CARD.card.page,
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    const { rerender, unmount } = renderWithProviders(
      <>
        <div data-testid="rules-face">
          <CardFace module={HOUSE_RULES_CARD} slot={dummySlot(HOUSE_RULES_CARD.card)} />
        </div>
        <ExpandedStencilSurface
          stencil={HOUSE_RULES_CARD.expanded!}
          context={rulesCtx}
          title={HOUSE_RULES_CARD.card.title}
          icon={HOUSE_RULES_CARD.icon}
          page={HOUSE_RULES_CARD.card.page}
          motion="settled"
        />
      </>,
      pageData,
    );

    expect(HOUSE_RULES_CARD.stencil?.kind).toBe('figure');
    expect(await within(screen.getByTestId('rules-face')).findByText('2')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('rules-face')).getByText('rules on record'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Say neighbors, not clients.').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Grants')).toBeInTheDocument();
    expect(screen.getByText(/Ana Ruiz/)).toBeInTheDocument();
    expect(screen.getByText('From Memory and Team routing')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Forget rule' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm forget' }));
    await waitFor(() =>
      expect(mutationMocks.hubForgetMemory).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'w-1' }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit in Team' }));
    expect(edit).toHaveBeenCalledWith('team');

    rerender(
      <div data-testid="rules-face">
        <CardFace module={HOUSE_RULES_CARD} slot={dummySlot(HOUSE_RULES_CARD.card, 'summary')} />
      </div>,
    );
    expect(within(screen.getByTestId('rules-face')).getByText('Totals only.')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('rules-face')).queryByText('Say neighbors, not clients.'),
    ).not.toBeInTheDocument();
    unmount();

    wsState.isAdminOrFounder = false;
    renderWithProviders(
      <ExpandedStencilSurface
        stencil={HOUSE_RULES_CARD.expanded!}
        context={rulesCtx}
        title={HOUSE_RULES_CARD.card.title}
        icon={HOUSE_RULES_CARD.icon}
        page={HOUSE_RULES_CARD.card.page}
        motion="settled"
      />,
      pageData,
    );
    expect(await screen.findByText('Say neighbors, not clients.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Forget rule' })).not.toBeInTheDocument();
  });
});
