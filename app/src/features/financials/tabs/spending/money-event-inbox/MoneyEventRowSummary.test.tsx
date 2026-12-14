import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { FinancialTransaction } from '@/types/financials';
import MoneyEventRowSummary from './MoneyEventRowSummary';

describe('MoneyEventRowSummary · Board 24 row presentation', () => {
  it('renders the date badge, Asked by text status pill, and Set a rule action on uncoded vendor rows', () => {
    const txn: FinancialTransaction = {
      id: 't-1',
      transaction_date: '2026-10-31',
      amount: 218,
      description: 'Home Depot · East Oakland',
      vendor_name: 'Home Depot',
      source: 'sms_receipt',
    } as unknown as FinancialTransaction;

    render(
      <MoneyEventRowSummary
        txn={txn}
        org={null}
        needs={{ missingProgram: true, missingCategory: true }}
        matchLabel={null}
      />,
    );

    expect(screen.getByTestId('money-event-date-badge')).toHaveTextContent('OCT31');
    expect(screen.getByText('Asked by text')).toBeInTheDocument();

    const ruleBtn = screen.getByRole('button', { name: 'Set a rule' });
    fireEvent.click(ruleBtn);
    expect(window.location.search).toBe('?tab=financials:mappings');
  });

  it('renders the Coded pill and omits Set a rule when program and category are present', () => {
    const txn: FinancialTransaction = {
      id: 't-2',
      transaction_date: '2026-10-22',
      amount: 1480,
      description: 'Lakeshore Learning · 60 books',
      vendor_name: 'Lakeshore Learning',
      source: 'plaid',
    } as unknown as FinancialTransaction;

    render(
      <MoneyEventRowSummary
        txn={txn}
        org={null}
        needs={{ missingProgram: false, missingCategory: false }}
        matchLabel="Matched invoice"
      />,
    );

    expect(screen.getByTestId('money-event-date-badge')).toHaveTextContent('OCT22');
    expect(screen.getByText('Coded')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set a rule' })).toBeNull();
  });
});
