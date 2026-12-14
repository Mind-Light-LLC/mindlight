import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSlot } from '@features/widgets';
import { setEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import type { PayoutRow } from '../../../utils/payoutsModel';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

const stripe = vi.hoisted(() => ({ status: vi.fn(), payouts: vi.fn(), settings: vi.fn() }));
vi.mock('@api', async (importOriginal) => {
  const api = await importOriginal<typeof import('@api')>();
  const reads = { getStripeConnectStatus: stripe.status, listStripePayouts: stripe.payouts };
  return { ...api, financialsApi: { ...api.financialsApi, ...reads } };
});
vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/dashboardNavigation')>()),
  dispatchDashboardSettingsNavigation: stripe.settings,
}));

import { buildPayoutsFace, payoutsCard, type PayoutsRead } from './payoutsCard';

const payout = (amount: number, status: string, arrivalDate: string | null = null) =>
  ({ id: `po_${amount}`, amount, currency: 'usd', status, arrivalDate }) as PayoutRow;
const health = { connected: true, payoutsEnabled: true };
const read = (rows: PayoutRow[], over: Partial<PayoutsRead> = {}): PayoutsRead => ({
  linked: true,
  status: { state: 'ready', data: health, http: null },
  settlements: { state: 'ready', rows },
  ...over,
});
const renderTab = vi.fn((tab: string) => <p>body for {tab}</p>);
const wrap = (stripeConnected: boolean) => {
  const value = {
    nonprofitId: 'org-1',
    nonprofit: {
      id: 'org-1',
      stripe_account_id: stripeConnected ? 'acct_42' : null,
      charges_enabled: stripeConnected,
    },
    connected: { stripe: stripeConnected },
    renderTab,
  } as unknown;
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient()}>
        <FinanceCardDataContext.Provider value={value as FinanceCardData}>
          {children}
        </FinanceCardDataContext.Provider>
      </QueryClientProvider>
    ),
  };
};

describe('buildPayoutsFace', () => {
  it('shows the latest payout to reach the bank, else what is on its way', () => {
    const paid = [payout(100, 'paid', '2026-10-01T00:00:00Z'), payout(6150, 'paid', '2026-11-06')];
    const latest = buildPayoutsFace(read([...paid, payout(900, 'in_transit')]));
    expect(latest).toMatchObject({ figure: { value: 6150, currency: 'USD' }, flag: null });
    expect(latest.line).toBe('reached your bank on November 6');
    const moving = buildPayoutsFace(read([payout(900, 'pending'), payout(100, 'in_transit')]));
    expect(moving).toMatchObject({ figure: { value: 1000 }, line: 'is on its way to your bank' });
  });

  it('flags a failed payout, or payouts paused in Stripe, and never invents a balance', () => {
    const failed = buildPayoutsFace(read([payout(80, 'failed')]));
    expect(failed).toMatchObject({ state: 'ready', figure: null, flag: 'A payout failed' });
    const off = { state: 'ready' as const, data: { ...health, payoutsEnabled: false }, http: null };
    expect(buildPayoutsFace(read([], { status: off })).flag).toBe('Payouts are paused');
    const none = { state: 'empty', line: 'No payout has reached your bank yet.' };
    expect(buildPayoutsFace(read([]))).toMatchObject(none);
  });

  it('reads nothing without a Stripe account, and keeps a refused read apart from a failed one', () => {
    const empty = { state: 'empty', connect: true, line: 'No payout account is connected yet.' };
    expect(buildPayoutsFace(read([], { linked: false }))).toMatchObject(empty);
    const off = { state: 'ready' as const, data: { connected: false }, http: null };
    expect(buildPayoutsFace(read([], { status: off }))).toMatchObject(empty);
    const no = { state: 'error' as const, data: null, http: 403 };
    const admins = buildPayoutsFace(read([], { status: no }));
    expect(admins).toMatchObject({ state: 'ready', line: 'Payouts are shown to billing admins.' });
    const states = [
      read([], { status: { ...no, http: 500 } }),
      read([], { status: { ...no, state: 'loading' } }),
      read([], { settlements: { state: 'idle', rows: [] } }),
      read([], { settlements: { state: 'error', rows: [] } }),
    ].map((one) => buildPayoutsFace(one).state);
    expect(states).toEqual(['error', 'loading', 'loading', 'error']);
  });
});

describe('payoutsCard', () => {
  const { card, useCardState } = payoutsCard;
  const slot: CardSlot = {
    card,
    visibility: 'full',
    savedSize: { colSpan: 1, rowSpan: 1 },
    size: { colSpan: 1, rowSpan: 1 },
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };

  it("is Payouts, fixed at 1x1 for bank accounts, and makes the Payouts tab's two reads", async () => {
    const facts = [card.key, card.title, card.group, card.fixed];
    expect(facts).toEqual(['payouts', 'Payouts', 'accounts-and-payroll', true]);
    stripe.status.mockResolvedValue({ data: health });
    stripe.payouts.mockResolvedValue({ payouts: [payout(6150, 'paid', '2026-11-06')] });
    render(<CardFace module={payoutsCard} slot={slot} />, wrap(true));
    expect(await screen.findByText('$6,150')).toBeInTheDocument();
    expect(screen.getByText('latest payout')).toBeInTheDocument();
    expect(screen.getByText('reached your bank on November 6')).toBeInTheDocument();
    expect(stripe.status).toHaveBeenCalledWith({ nonprofitId: 'org-1' });
    expect(stripe.payouts).toHaveBeenCalledWith({ nonprofitId: 'org-1' });
  });

  it('draws forbidden and failed payout states cleanly through the figure stencil', async () => {
    const forbidden = new Error('Forbidden');
    setEdgeInvokeDetails(forbidden, { functionName: 'stripe-connect-status', status: 403 });
    stripe.status.mockRejectedValueOnce(forbidden);
    const forbiddenView = render(<CardFace module={payoutsCard} slot={slot} />, wrap(true));
    expect(await screen.findByText('Admins only')).toBeInTheDocument();
    expect(screen.getByText('Restricted')).toBeInTheDocument();
    expect(screen.getByText('Payouts are shown to billing admins.')).toBeInTheDocument();
    forbiddenView.unmount();

    stripe.status.mockResolvedValue({ data: health });
    stripe.payouts.mockResolvedValue({ payouts: [payout(80, 'failed')] });
    const failedView = render(<CardFace module={payoutsCard} slot={slot} />, wrap(true));
    expect(await screen.findByText('A payout failed')).toBeInTheDocument();
    expect(screen.getByText('No payout has reached your bank yet.')).toBeInTheDocument();
    expect(failedView.container.querySelector('[data-zero="true"]')).not.toBeNull();
  });

  it('offers to connect Stripe when no account is on record, and lazy-loads PayoutsTab directly', async () => {
    stripe.status.mockClear();
    const state = renderHook(useCardState, wrap(false)).result.current;
    expect(state).toMatchObject({
      status: 'not-connected',
      source: 'Stripe',
      action: { label: 'Connect Stripe' },
    });
    if (state.status === 'not-connected') state.action?.onClick();
    expect(stripe.settings).toHaveBeenCalledWith('integrations', 'Connect Stripe');
    expect(stripe.status).not.toHaveBeenCalled();
    expect(payoutsCard.Popup).toBeUndefined();
    expect(payoutsCard.expanded?.kind).toBe('action-queue');
    expect(payoutsCard.expanded?.shape).toBe('ledger');
  });
});
