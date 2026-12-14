import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CodingQueueCard, ObligationsCard } from './OverviewBoardCards';
import { buildCodingQueueModel, buildObligationsModel } from './overviewBoardModel';

describe('ObligationsCard', () => {
  const asOf = new Date('2026-10-15T12:00:00Z');

  it('renders dated obligations, covered status, and Ask Phil action for restricted spend-down', () => {
    const onOpenSpending = vi.fn();
    const onOpenFunds = vi.fn();
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('open-phil', listener);

    const model = buildObligationsModel({
      monthlyBurn: 38_400,
      unrestrictedCash: 184_200,
      restrictedCash: 25_000,
      balancesKnown: true,
      hasExpenseHistory: true,
      funds: [{ id: 'f1', name: 'Measure H youth grant', type: 'temporarily', balance: 25_000 }],
      asOf,
    });

    render(
      <ObligationsCard model={model} onOpenSpending={onOpenSpending} onOpenFunds={onOpenFunds} />,
    );

    const card = screen.getByRole('region', { name: /obligations/i });
    expect(card.textContent).toContain('2 due in 30 days');
    expect(card.textContent).toContain('Monthly operating cycle, $38,400');
    expect(card.textContent).toContain('Covered');
    expect(card.textContent).toContain('Measure H youth grant, $25,000 held');
    expect(card.textContent).toContain('Q4 board pack');

    fireEvent.click(screen.getByRole('button', { name: /all 3/i }));
    expect(onOpenSpending).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /ask phil/i }));
    expect(onOpenFunds).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
    expect(events[0]?.detail?.prompt).toMatch(/Measure H youth grant/);

    window.removeEventListener('open-phil', listener);
  });

  it('renders an unavailable note when reads failed', () => {
    const model = buildObligationsModel({
      monthlyBurn: 0,
      unrestrictedCash: 0,
      restrictedCash: 0,
      balancesKnown: false,
      hasExpenseHistory: false,
      asOf,
    });
    render(
      <ObligationsCard model={model} onOpenSpending={vi.fn()} onOpenFunds={vi.fn()} readFailed />,
    );
    expect(screen.getByText(/obligation coverage is unavailable/i)).toBeTruthy();
  });
});

describe('CodingQueueCard', () => {
  it('renders matched and uncoded counts and dispatches Phil expense classification on Code with Phil', () => {
    const onOpenInbox = vi.fn();
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('open-phil', listener);

    const model = buildCodingQueueModel([
      {
        id: 'tx-uncoded-1',
        transaction_type: 'expense',
        amount: 640,
        description: 'Youth workshop supplies',
      },
      {
        id: 'tx-matched-1',
        transaction_type: 'expense',
        amount: 1200,
        program_id: 'p1',
        category: 'Rent',
        match_kind: 'vendor_invoice',
      },
    ]);

    render(<CodingQueueCard model={model} nonprofitId="np-1" onOpenInbox={onOpenInbox} />);

    const card = screen.getByRole('region', { name: /coding queue/i });
    expect(card.textContent).toContain('1 of 2 charges still uncoded');
    expect(card.textContent).toContain('$640 waiting');
    expect(card.textContent).toContain('1 charge matched to obligations');
    expect(card.textContent).toContain('1 charge needs a program or fund');

    fireEvent.click(screen.getByRole('button', { name: /review 1/i }));
    expect(onOpenInbox).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /code with phil/i }));
    expect(onOpenInbox).toHaveBeenCalledTimes(2);
    expect(events).toHaveLength(1);
    expect(events[0]?.detail?.sourceContext).toEqual({
      kind: 'money_row',
      transactionId: 'tx-uncoded-1',
      nonprofitId: 'np-1',
    });

    window.removeEventListener('open-phil', listener);
  });

  it('shows unavailable note when transaction read failed', () => {
    const model = buildCodingQueueModel([]);
    render(<CodingQueueCard model={model} onOpenInbox={vi.fn()} readFailed />);
    expect(screen.getByText(/coding queue counts are unavailable/i)).toBeTruthy();
  });
});
