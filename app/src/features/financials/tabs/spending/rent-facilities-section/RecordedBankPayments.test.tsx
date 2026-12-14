import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecordedBankPayments } from './RecordedBankPayments';
import { fmtPaymentDollars, type RecurringMatchTransaction } from './helpers';

/**
 * The real formatter still runs. It is only wrapped so a test can read the
 * number the component hands it: the formatter strips signs and NaN on its own,
 * which would otherwise hide a component that stopped doing so.
 */
vi.mock('./helpers', async (importOriginal) => {
  const real = await importOriginal<typeof import('./helpers')>();
  return { ...real, fmtPaymentDollars: vi.fn(real.fmtPaymentDollars) };
});

const vendors = [
  'Pacific Gas',
  'City Water',
  'Office Depot',
  'Janitorial Co',
  'Landlord LLC',
  'Waste Hauler',
];

const sixPayments: RecurringMatchTransaction[] = vendors.map((vendor, index) => ({
  id: `pay-${index + 1}`,
  vendor_name: vendor,
  amount: -1200,
  transaction_date: `2026-0${index + 1}-15`,
  transaction_type: 'expense',
}));

const COUNT_LINE = /^Showing \d+ of \d+ recorded bank payments$/;

const sixLabels = vendors.map((vendor, index) => `2026-0${index + 1}-15 · ${vendor}`);

/** Row labels in the order they appear on the card, top to bottom. */
function rowLabels(): string[] {
  return screen.getAllByText(/ · /).map((node) => node.textContent ?? '');
}

/** The amount sits beside the label in the same row, so read it from the row. */
function amountFor(label: string): string {
  const row = screen.getByText(label).parentElement;
  if (!row) throw new Error(`No row found for "${label}"`);
  const amounts = within(row).getAllByText(/^\$/);
  expect(amounts).toHaveLength(1);
  return amounts[0].textContent ?? '';
}

describe('RecordedBankPayments with four or fewer payments', () => {
  it('lists every payment with no count line and no toggle', () => {
    render(<RecordedBankPayments payments={sixPayments.slice(0, 4)} />);

    expect(screen.getByText('Recorded bank payments')).toBeInTheDocument();
    expect(screen.getByText('2026-01-15 · Pacific Gas')).toBeInTheDocument();
    expect(screen.getByText('2026-02-15 · City Water')).toBeInTheDocument();
    expect(screen.getByText('2026-03-15 · Office Depot')).toBeInTheDocument();
    expect(screen.getByText('2026-04-15 · Janitorial Co')).toBeInTheDocument();
    expect(rowLabels()).toEqual(sixLabels.slice(0, 4));

    expect(screen.queryByText(COUNT_LINE)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows only the heading when there are no payments', () => {
    render(<RecordedBankPayments payments={[]} />);

    expect(screen.getByText('Recorded bank payments')).toBeInTheDocument();
    expect(screen.queryByText(/·/)).toBeNull();
    expect(screen.queryByText(/\$/)).toBeNull();
    expect(screen.queryByText(COUNT_LINE)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('RecordedBankPayments with more than four payments', () => {
  it('previews the first four and says how many are recorded', () => {
    render(<RecordedBankPayments payments={sixPayments} />);

    expect(screen.getByText('Showing 4 of 6 recorded bank payments')).toBeInTheDocument();
    expect(screen.getByText('2026-01-15 · Pacific Gas')).toBeInTheDocument();
    expect(screen.getByText('2026-04-15 · Janitorial Co')).toBeInTheDocument();
    expect(screen.queryByText(/Landlord LLC/)).toBeNull();
    expect(screen.queryByText(/Waste Hauler/)).toBeNull();
    expect(rowLabels()).toEqual(sixLabels.slice(0, 4));

    expect(
      screen.getByRole('button', { name: 'Show all recorded bank payments' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('counts the real total, not a fixed number', () => {
    render(<RecordedBankPayments payments={sixPayments.slice(0, 5)} />);

    expect(screen.getByText('Showing 4 of 5 recorded bank payments')).toBeInTheDocument();
    expect(screen.queryByText(/Landlord LLC/)).toBeNull();
  });

  it('shows every payment on Show all, then collapses back to the preview', () => {
    render(<RecordedBankPayments payments={sixPayments} />);

    fireEvent.click(screen.getByRole('button', { name: 'Show all recorded bank payments' }));

    expect(rowLabels()).toEqual(sixLabels);
    expect(screen.getByText('2026-05-15 · Landlord LLC')).toBeInTheDocument();
    expect(screen.getByText('2026-06-15 · Waste Hauler')).toBeInTheDocument();
    expect(screen.queryByText(COUNT_LINE)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show all recorded bank payments' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show first 4 recorded bank payments' }));

    expect(rowLabels()).toEqual(sixLabels.slice(0, 4));
    expect(screen.queryByText(/Landlord LLC/)).toBeNull();
    expect(screen.queryByText(/Waste Hauler/)).toBeNull();
    expect(screen.getByText('Showing 4 of 6 recorded bank payments')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Show all recorded bank payments' }),
    ).toBeInTheDocument();
  });
});

describe('RecordedBankPayments row label fallbacks', () => {
  it('reads "Recorded" when the payment has no date', () => {
    const payments: RecurringMatchTransaction[] = [
      { id: 'no-date', vendor_name: 'Pacific Gas', amount: -80 },
      { id: 'null-date', vendor_name: 'City Water', amount: -40, transaction_date: null },
      { id: 'empty-date', vendor_name: 'Office Depot', amount: -20, transaction_date: '' },
    ];
    render(<RecordedBankPayments payments={payments} />);

    expect(screen.getByText('Recorded · Pacific Gas')).toBeInTheDocument();
    expect(screen.getByText('Recorded · City Water')).toBeInTheDocument();
    expect(screen.getByText('Recorded · Office Depot')).toBeInTheDocument();
  });

  it('keeps only the calendar day from a full timestamp', () => {
    const payments: RecurringMatchTransaction[] = [
      { id: 'stamp', vendor_name: 'Landlord LLC', transaction_date: '2026-03-09T17:45:00Z' },
    ];
    render(<RecordedBankPayments payments={payments} />);

    expect(screen.getByText('2026-03-09 · Landlord LLC')).toBeInTheDocument();
  });

  it('falls back from vendor to description, then to "Bank payment"', () => {
    const payments: RecurringMatchTransaction[] = [
      {
        id: 'vendor-wins',
        vendor_name: 'Landlord LLC',
        description: 'ACH DEBIT 4471',
        transaction_date: '2026-01-01',
      },
      {
        id: 'null-vendor',
        vendor_name: null,
        description: 'CHECK 1042',
        transaction_date: '2026-01-02',
      },
      {
        id: 'empty-vendor',
        vendor_name: '',
        description: 'WIRE OUT 77',
        transaction_date: '2026-01-03',
      },
      { id: 'neither', transaction_date: '2026-01-04' },
    ];
    render(<RecordedBankPayments payments={payments} />);

    expect(screen.getByText('2026-01-01 · Landlord LLC')).toBeInTheDocument();
    expect(screen.queryByText(/ACH DEBIT 4471/)).toBeNull();
    expect(screen.getByText('2026-01-02 · CHECK 1042')).toBeInTheDocument();
    expect(screen.getByText('2026-01-03 · WIRE OUT 77')).toBeInTheDocument();
    expect(screen.getByText('2026-01-04 · Bank payment')).toBeInTheDocument();
  });

  it('reads "Recorded · Bank payment" when a payment has neither a date nor a name', () => {
    render(<RecordedBankPayments payments={[{ id: 'bare', vendor_name: '', description: '' }]} />);

    expect(screen.getByText('Recorded · Bank payment')).toBeInTheDocument();
    expect(amountFor('Recorded · Bank payment')).toBe('$0');
  });
});

describe('RecordedBankPayments amounts', () => {
  it('renders a negative bank amount as a positive dollar figure', () => {
    render(<RecordedBankPayments payments={sixPayments.slice(0, 1)} />);

    expect(amountFor('2026-01-15 · Pacific Gas')).toBe('$1,200');
    expect(screen.queryByText(/-\s*\$|\$\s*-/)).toBeNull();
  });

  it('hands the formatter a clean positive number, never a sign or NaN', () => {
    const payments: RecurringMatchTransaction[] = [
      { id: 'debit', vendor_name: 'Pacific Gas', amount: -1200 },
      { id: 'text-debit', vendor_name: 'City Water', amount: '-45.25' },
      { id: 'junk', vendor_name: 'Office Depot', amount: 'n/a' },
      { id: 'missing', vendor_name: 'Landlord LLC' },
    ];
    const formatter = vi.mocked(fmtPaymentDollars);
    formatter.mockClear();
    render(<RecordedBankPayments payments={payments} />);

    expect(formatter.mock.calls.map(([dollars]) => dollars)).toEqual([1200, 45.25, 0, 0]);
    expect(amountFor('Recorded · Pacific Gas')).toBe('$1,200');
  });

  it('formats each row from its own amount, with cents only when there are cents', () => {
    const payments: RecurringMatchTransaction[] = [
      { id: 'neg-cents', vendor_name: 'Pacific Gas', amount: -1234.5 },
      { id: 'pos-whole', vendor_name: 'City Water', amount: 300 },
      { id: 'text-neg', vendor_name: 'Office Depot', amount: '-45.25' },
      { id: 'big', vendor_name: 'Landlord LLC', amount: -2500000 },
    ];
    render(<RecordedBankPayments payments={payments} />);

    expect(amountFor('Recorded · Pacific Gas')).toBe('$1,234.50');
    expect(amountFor('Recorded · City Water')).toBe('$300');
    expect(amountFor('Recorded · Office Depot')).toBe('$45.25');
    expect(amountFor('Recorded · Landlord LLC')).toBe('$2,500,000');
  });

  it('shows $0 when the amount is missing or not a number', () => {
    const payments: RecurringMatchTransaction[] = [
      { id: 'missing', vendor_name: 'Pacific Gas' },
      { id: 'null', vendor_name: 'City Water', amount: null },
      { id: 'junk', vendor_name: 'Office Depot', amount: 'n/a' },
    ];
    render(<RecordedBankPayments payments={payments} />);

    expect(amountFor('Recorded · Pacific Gas')).toBe('$0');
    expect(amountFor('Recorded · City Water')).toBe('$0');
    expect(amountFor('Recorded · Office Depot')).toBe('$0');
  });

  it('keeps amounts on the rows revealed by Show all', () => {
    const payments = sixPayments.map((payment, index) => ({
      ...payment,
      amount: -(index + 1) * 100,
    }));
    render(<RecordedBankPayments payments={payments} />);

    expect(amountFor('2026-04-15 · Janitorial Co')).toBe('$400');

    fireEvent.click(screen.getByRole('button', { name: 'Show all recorded bank payments' }));

    expect(amountFor('2026-05-15 · Landlord LLC')).toBe('$500');
    expect(amountFor('2026-06-15 · Waste Hauler')).toBe('$600');
  });
});
