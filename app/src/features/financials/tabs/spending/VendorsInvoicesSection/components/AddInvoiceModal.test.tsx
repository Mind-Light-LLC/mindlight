import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { pickCalendarDate } from '@components/ui/pickCalendarDate';
import { describe, expect, it, vi } from 'vitest';
import AddInvoiceModal from './AddInvoiceModal';
import { parseApprovalAmount, summarizeApprovalMoney } from '../../../../approvals/approvalMoney';

const props = { isOpen: true, vendorName: 'Lighting vendor', saving: false, onClose: vi.fn() };
const change = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const chooseCurrency = (code: string) => {
  fireEvent.click(screen.getByLabelText(/Currency/));
  fireEvent.click(screen.getByRole('option', { name: new RegExp(`^${code}\\b`) }));
};
const complete = () => {
  change(/Description/, 'Workshop lights');
  change(/^Amount/, '12.50');
  pickCalendarDate(screen.getByLabelText(/Invoice date/), '2026-09-10');
  chooseCurrency('USD');
};

describe('Invoice date, currency and exact amount input', () => {
  it('keeps exact cents and separates recorded currencies from incomplete rows', () => {
    expect(parseApprovalAmount('0.29')).toBe(29);
    expect(parseApprovalAmount('21474836.47')).toBe(2147483647);
    expect(
      summarizeApprovalMoney([
        { amount: 29, currency: 'USD' },
        { amount: 21, currency: 'USD' },
        { amount: 100, currency: 'INR' },
        { amount: 100, currency: null },
      ]),
    ).toEqual({ count: 4, label: 'INR 1.00 · USD 0.50 · 1 incomplete' });
  });
  it('starts date and currency blank and requires both explicitly', () => {
    const onAdd = vi.fn();
    render(<AddInvoiceModal {...props} onAdd={onAdd} />);
    expect(screen.getByLabelText(/Invoice date/)).toHaveTextContent(/select a date/i);
    expect(screen.getByLabelText(/Currency/)).toHaveTextContent(/choose a currency/i);
    change(/Description/, 'Workshop lights');
    change(/^Amount/, '12.50');
    const submit = screen.getByRole('button', { name: 'Create draft' });
    expect(submit).toBeDisabled();
    pickCalendarDate(screen.getByLabelText(/Invoice date/), '2026-09-10');
    expect(submit).toBeDisabled();
    chooseCurrency('USD');
    fireEvent.click(submit);
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        amountDollars: '12.50',
        invoice_date: '2026-09-10',
        currency: 'USD',
      }),
    );
  });

  it.each(['1.005', '12junk', '1e3', '-1', '0', '21474836.48'])(
    'refuses invalid or unrepresentable amount %s',
    (amount) => {
      const onAdd = vi.fn();
      render(<AddInvoiceModal {...props} onAdd={onAdd} />);
      complete();
      change(/^Amount/, amount);
      fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
      expect(onAdd).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Create draft' })).toBeDisabled();
    },
  );

  it('accepts the exact integer storage boundary', () => {
    const onAdd = vi.fn();
    render(<AddInvoiceModal {...props} onAdd={onAdd} />);
    complete();
    change(/^Amount/, '21474836.47');
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ amountDollars: '21474836.47' }));
  });

  it('keeps unknown legacy date and currency blank when editing', () => {
    render(
      <AddInvoiceModal
        {...props}
        onAdd={vi.fn()}
        invoice={{
          id: 'legacy',
          status: 'draft',
          amount: 1250,
          currency: null,
          invoice_date: null,
          description: 'Old record',
        }}
      />,
    );
    expect(screen.getByLabelText(/Invoice date/)).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent(
      /choose a currency/i,
    );
    expect(screen.getByLabelText(/^Amount/)).toHaveValue('12.50');
    expect(screen.getByRole('button', { name: 'Save details' })).toBeDisabled();
  });

  it('shows a failed write while preserving the entered invoice', () => {
    const { rerender } = render(<AddInvoiceModal {...props} onAdd={vi.fn()} />);
    complete();
    rerender(
      <AddInvoiceModal
        {...props}
        onAdd={vi.fn()}
        error="Invoice was not saved: permission denied"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('permission denied');
    expect(screen.getByLabelText(/^Amount/)).toHaveValue('12.50');
    expect(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent(/^USD\b/);
  });
});
