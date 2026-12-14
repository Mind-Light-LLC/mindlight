import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSize, type CardSizeClass, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

const apiMocks = vi.hoisted(() => ({
  listCostAllocationBases: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  costAllocationBasesApi: {
    listCostAllocationBases: apiMocks.listCostAllocationBases,
  },
}));

vi.mock('../../../tabs/spending/rent-facilities-section/AllocationBasesPanel', () => ({
  AllocationBasesPanel: (props: { nonprofitId?: string | null }) => (
    <p>{`allocation bases panel for ${props.nonprofitId ?? 'none'}`}</p>
  ),
}));

import { allocationBasesCard, buildAllocationBasesFace } from './allocationBasesCard';

const BASES = [
  {
    id: 'b1',
    name: 'HQ Square Footage',
    basis_type: 'square_footage',
    program_pct: 78,
    management_pct: 14,
    fundraising_pct: 8,
    effective_from: '2026-01-01',
  },
  {
    id: 'b2',
    name: 'Shared IT FTE',
    basis_type: 'fte',
    program_pct: 85,
    management_pct: 10,
    fundraising_pct: 5,
    effective_from: '2026-01-01',
  },
];

function fixture(over: Record<string, unknown> = {}): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    costAllocationBases: { status: 'ready', rows: BASES, retry: vi.fn() },
    ...over,
  } as unknown as FinanceCardData;
}

function wrap(data: FinanceCardData, client = new QueryClient()) {
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
      </QueryClientProvider>
    ),
  };
}

const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};

function slotAt(sizeClass: CardSizeClass, visibility: CardSlot['visibility'] = 'full'): CardSlot {
  const size = SIZES[sizeClass];
  return {
    card: allocationBasesCard.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

describe('allocationBasesCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds active basis count and primary functional split summary', () => {
    const face = buildAllocationBasesFace({
      costAllocationBases: { status: 'ready', rows: BASES, retry: () => undefined },
    });
    expect(face).toMatchObject({
      state: 'ready',
      count: 2,
      unit: 'bases',
      line: 'HQ Square Footage · 78% program · 14% M&G',
    });

    const single = buildAllocationBasesFace({
      costAllocationBases: { status: 'ready', rows: [BASES[0]], retry: () => undefined },
    });
    expect(single.unit).toBe('basis');
  });

  it('renders chart:strip across sizes without Show all button, opens slice category, redacts summary, and declares graph-explorer expanded stencil', () => {
    const { card, reads, expanded, Popup } = allocationBasesCard;
    expect(card).toMatchObject({
      key: 'allocation-bases',
      title: 'Allocation bases',
      group: 'accounts-and-payroll',
      defaultSize: { colSpan: 1, rowSpan: 1 },
    });
    expect(reads).toEqual(['costAllocationBases']);

    const data = fixture();
    const oneByOne = render(
      <CardFace module={allocationBasesCard} slot={slotAt('1x1')} />,
      wrap(data),
    );
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('bases')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /HQ Square Footage/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show all allocation bases/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Program/i })).toBeNull();
    oneByOne.unmount();

    const open = vi.fn();
    const wide = render(
      <CardFace module={allocationBasesCard} slot={slotAt('wide')} open={open} />,
      wrap(data),
    );
    expect(screen.queryByRole('button', { name: /Show all allocation bases/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Program.*78%/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Management & General.*14%/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Program/i }));
    expect(open).toHaveBeenCalledWith({ category: 'program' });
    wide.unmount();

    const large = render(
      <CardFace module={allocationBasesCard} slot={slotAt('large')} open={open} />,
      wrap(data),
    );
    expect(screen.getByRole('button', { name: /Fundraising.*8%/i })).toBeInTheDocument();
    large.unmount();

    const summary = render(
      <CardFace module={allocationBasesCard} slot={slotAt('wide', 'summary')} />,
      wrap(data),
    );
    expect(screen.getByText('Primary functional cost split')).toBeInTheDocument();
    expect(screen.queryByText(/HQ Square Footage/)).toBeNull();
    summary.unmount();

    const unlinked = fixture({
      costAllocationBases: { status: 'ready', rows: [], retry: vi.fn() },
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    });
    expect(
      renderHook(() => allocationBasesCard.useCardState(), wrap(unlinked)).result.current,
    ).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });

    expect(Popup).toBeUndefined();
    expect(expanded).toMatchObject({ kind: 'graph-explorer', shape: 'wide' });
  });

  it('falls back to listCostAllocationBases query when provider read is idle', async () => {
    apiMocks.listCostAllocationBases.mockResolvedValue({ data: BASES, error: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const data = fixture({ costAllocationBases: { status: 'idle', rows: [], retry: vi.fn() } });
    const { result } = renderHook(() => allocationBasesCard.useCardState(), wrap(data, client));
    await waitFor(() => expect(result.current).toEqual({ status: 'ready' }));
    expect(apiMocks.listCostAllocationBases).toHaveBeenCalledWith('org-1');
  });
});
