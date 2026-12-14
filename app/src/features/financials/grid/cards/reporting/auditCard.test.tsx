import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FinanceAuditReceipt } from '@api';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

const m = vi.hoisted(() => ({ audit: vi.fn() }));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return { ...actual, financeAuditApi: { ...actual.financeAuditApi, list: m.audit } };
});

import { auditCard, auditEntityLabel, buildAuditFace } from './auditCard';

const META = { source: 'finance-db-trigger', entity_type: 'vendor_invoices', entity_id: 'i1' };
const RECEIPT = {
  id: 'rec-1',
  created_at: '2026-11-08T10:00:00Z',
  action: 'vendor_invoices_update',
  status: 'recorded',
  actor_kind: 'human',
  metadata: META,
} as unknown as FinanceAuditReceipt;
const UNKNOWN_RECEIPT = {
  id: 'rec-2',
  created_at: '2026-11-09T10:00:00Z',
  action: 'unknown_internal_table_insert',
  status: 'recorded',
  actor_kind: 'human',
  metadata: {
    source: 'finance-db-trigger',
    entity_type: 'unknown_internal_table',
    entity_id: 'x9',
  },
} as unknown as FinanceAuditReceipt;
const LONG_STATUS_RECEIPT = {
  id: 'rec-3',
  created_at: '2026-11-10T10:00:00Z',
  action: 'cost_allocation_bases_update',
  status: 'recorded_after_comprehensive_multi_department_reconciliation_verification_check',
  actor_kind: 'ai',
  metadata: {
    source: 'finance-db-trigger',
    entity_type: 'cost_allocation_bases',
    entity_id: 'b1',
  },
} as unknown as FinanceAuditReceipt;

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: auditCard.card,
    visibility,
    savedSize: auditCard.card.defaultSize,
    size: auditCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function wrap() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const value = { nonprofitId: 'org-1' } as unknown as FinanceCardData;
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <FinanceCardDataContext.Provider value={value}>{children}</FinanceCardDataContext.Provider>
      </QueryClientProvider>
    ),
  };
}

function expandedContext(over: Partial<ExpandedStencilContext> = {}): ExpandedStencilContext {
  return {
    card: auditCard.card,
    page: 'finances',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.audit.mockResolvedValue({ data: [RECEIPT, UNKNOWN_RECEIPT], error: null });
});

describe('auditCard', () => {
  it('renders feed newest-first with plain labels, safe unknown-table fallback, summary count, and dossier-split expanded stencil', async () => {
    const { card, expanded, useCardState } = auditCard;
    expect(card).toMatchObject({ key: 'audit', group: 'accounts-and-payroll', fixed: true });
    expect(expanded?.kind).toBe('dossier-split');
    expect(auditCard.Popup).toBeUndefined();
    expect(auditEntityLabel('vendor_invoices')).toBe('Vendor invoice');
    expect(auditEntityLabel('unknown_internal_table')).toBe('Finance record');
    expect(buildAuditFace({ status: 'ready', receipts: [RECEIPT] })).toMatchObject({
      state: 'ready',
      count: 1,
    });

    const open = vi.fn();
    const faceView = render(
      <CardFace module={auditCard} slot={slotAt('full')} open={open} />,
      wrap(),
    );
    expect(await screen.findByText('Created finance record')).toBeInTheDocument();
    expect(screen.getByText('Changed vendor invoice')).toBeInTheDocument();
    expect(screen.getByText('Nov 9')).toBeInTheDocument();
    expect(screen.getByText('Nov 8')).toBeInTheDocument();
    expect(faceView.container.textContent).not.toContain('unknown_internal_table');
    expect(faceView.container.textContent).not.toContain('unknown internal table');

    fireEvent.click(screen.getByRole('button', { name: /Changed vendor invoice/i }));
    expect(open).toHaveBeenCalledWith({ item: 'rec-1' });
    faceView.unmount();

    const summary = render(<CardFace module={auditCard} slot={slotAt('summary')} />, wrap());
    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(screen.getByText('changes on record')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Changed vendor invoice')).toBeNull();
    summary.unmount();

    m.audit.mockResolvedValueOnce({ data: null, error: new Error('denied') });
    const errHook = renderHook(useCardState, wrap());
    await waitFor(() => expect(errHook.result.current.status).toBe('error'));
    if (errHook.result.current.status === 'error') errHook.result.current.retry();
    expect(m.audit).toHaveBeenCalledTimes(4);

    m.audit.mockResolvedValueOnce({ data: [], error: null });
    const emptyHook = renderHook(useCardState, wrap());
    await waitFor(() => expect(emptyHook.result.current.status).toBe('empty'));

    m.audit.mockResolvedValueOnce({
      data: [RECEIPT, UNKNOWN_RECEIPT, LONG_STATUS_RECEIPT],
      error: null,
    });
    const expView = render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ initialFilter: { item: 'rec-1' } })}
        title={card.title}
        icon={auditCard.icon}
        page="finances"
      />,
      wrap(),
    );
    expect(await screen.findByTestId('expanded-dossier-split')).toBeInTheDocument();
    expect(screen.getByText('Immutable database receipt')).toBeInTheDocument();
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
    expView.unmount();

    m.audit.mockResolvedValueOnce({ data: [RECEIPT], error: null });
    render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ visibility: 'summary' })}
        title={card.title}
        icon={auditCard.icon}
        page="finances"
      />,
      wrap(),
    );
    expect(await screen.findByText('Totals only')).toBeInTheDocument();
    expect(screen.queryByText('Changed vendor invoice')).toBeNull();
  });
});
