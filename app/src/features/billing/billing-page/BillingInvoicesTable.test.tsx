import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import BillingInvoicesTable, { type BillingInvoicesTableProps } from './BillingInvoicesTable';

const SAMPLE_INVOICES: BillingInvoicesTableProps['invoices'] = [
  {
    id: 'inv-1',
    number: 'INV-1001',
    date: 'Oct 15, 2026',
    amount: '$150.00',
    status: 'paid',
    pdfUrl: 'https://pay.stripe.com/invoice/inv-1/pdf',
  },
  {
    id: 'inv-2',
    number: null,
    date: null,
    amount: '',
    status: null,
    pdfUrl: null,
    hostedInvoiceUrl: 'https://invoice.stripe.com/i/inv-2',
  },
  {
    id: 'inv-3',
    number: 'INV-1003',
    date: 'Aug 15, 2026',
    amount: 0,
    status: 'open',
    pdfUrl: null,
    hostedInvoiceUrl: null,
  },
];

describe('BillingInvoicesTable', () => {
  it('renders semantic table columns inside a focusable region and links PDF or hosted receipts', () => {
    render(
      <BillingInvoicesTable ariaLabel="Organization invoice records" invoices={SAMPLE_INVOICES} />,
    );

    const region = screen.getByRole('region', { name: 'Organization invoice records' });
    expect(region).toHaveAttribute('tabIndex', '0');

    const table = within(region).getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Invoice' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Date' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Amount' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Receipt' })).toBeInTheDocument();

    expect(within(table).getByText('INV-1001')).toBeInTheDocument();
    expect(within(table).getByText('$150.00')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Download PDF for INV-1001' })).toHaveAttribute(
      'href',
      'https://pay.stripe.com/invoice/inv-1/pdf',
    );

    // Fallback row values and hostedInvoiceUrl fallback
    expect(within(table).getByText('Recent')).toBeInTheDocument();
    expect(within(table).getByText('$0.00')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Download PDF for invoice' })).toHaveAttribute(
      'href',
      'https://invoice.stripe.com/i/inv-2',
    );

    // Numeric 0 amount and missing receipt fallback
    expect(within(table).getByText('OPEN')).toBeInTheDocument();
    expect(within(table).getByText('On file')).toBeInTheDocument();
  });

  it('renders ListRow items in rows layout with metadata, status badges, and receipt actions', () => {
    render(
      <BillingInvoicesTable
        ariaLabel="Compact invoice list"
        layout="rows"
        invoices={SAMPLE_INVOICES}
      />,
    );

    const region = screen.getByRole('region', { name: 'Compact invoice list' });
    const list = within(region).getByRole('list');
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);

    expect(within(list).getByText('INV-1001')).toBeInTheDocument();
    expect(within(list).getByText('Oct 15, 2026')).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'Download PDF for INV-1001' })).toHaveAttribute(
      'href',
      'https://pay.stripe.com/invoice/inv-1/pdf',
    );
    expect(within(list).getByText('OPEN')).toBeInTheDocument();
    expect(within(list).getByText('On file')).toBeInTheDocument();
  });
});
