import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FundLedger, { type LedgerFund } from './FundLedger';

const SAMPLE_FUNDS: LedgerFund[] = [
  { id: 'f-1', name: 'General operating', type: 'unrestricted', balance: 62400 },
  {
    id: 'f-2',
    name: 'Title II youth literacy',
    type: 'temporarily',
    balance: 24500,
    expires_at: '2027-06-30T00:00:00Z',
    program_id: 'prog-1',
  },
  { id: 'f-3', name: 'Emergency reserve', type: 'permanently', balance: 4000 },
];

describe('FundLedger · Board 23 one fund per row', () => {
  it('renders loading, error, and empty states honestly without inventing $0', () => {
    const { rerender } = render(
      <FundLedger
        loading={true}
        funds={[]}
        isDeleting={false}
        handleDeleteFund={vi.fn()}
        programLabels={{}}
        grantLabelsByFund={{}}
        inflowByFund={{}}
      />,
    );
    expect(screen.getByLabelText(/Loading fund ledger/i)).toBeInTheDocument();

    rerender(
      <FundLedger
        loading={false}
        funds={[]}
        error="timeout"
        isDeleting={false}
        handleDeleteFund={vi.fn()}
        programLabels={{}}
        grantLabelsByFund={{}}
        inflowByFund={{}}
      />,
    );
    expect(screen.getByText(/Fund balances could not be loaded/i)).toBeInTheDocument();

    rerender(
      <FundLedger
        loading={false}
        funds={[]}
        isDeleting={false}
        handleDeleteFund={vi.fn()}
        programLabels={{}}
        grantLabelsByFund={{}}
        inflowByFund={{}}
      />,
    );
    expect(screen.getByText(/No named funds in the register/i)).toBeInTheDocument();
  });

  it('shows what is left, spend-down deadline, Spend freely / Eligible charges / Designated controls', () => {
    const events: CustomEvent[] = [];
    const onPhil = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('open-phil', onPhil);

    render(
      <FundLedger
        loading={false}
        funds={SAMPLE_FUNDS}
        isDeleting={false}
        handleDeleteFund={vi.fn()}
        programLabels={{ 'prog-1': 'Youth Literacy' }}
        grantLabelsByFund={{ 'f-2': ['Title II Award'] }}
        inflowByFund={{ 'f-2': 50000 }}
      />,
    );

    expect(screen.getByText('General operating')).toBeInTheDocument();
    expect(screen.getByText('Spend freely')).toBeInTheDocument();
    expect(screen.getByText('Designated')).toBeInTheDocument();
    expect(screen.getByText(/\$24,500 of \$50,000 remains/i)).toBeInTheDocument();
    expect(screen.getByText(/Spend-down by/i)).toBeInTheDocument();

    const eligibleBtn = screen.getByRole('button', { name: 'Eligible charges' });
    fireEvent.click(eligibleBtn);
    expect(events).toHaveLength(1);
    expect(String((events[0].detail as { prompt: string }).prompt)).toContain(
      'Title II youth literacy',
    );

    window.removeEventListener('open-phil', onPhil);
  });
});
