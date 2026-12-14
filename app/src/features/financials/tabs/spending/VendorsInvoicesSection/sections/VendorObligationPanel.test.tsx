import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import VendorObligationPanel from './VendorObligationPanel';
import type { InvoiceRecord } from '../types';

const vendor = (over: Record<string, unknown> = {}) => ({
  id: 'v1',
  name: 'A. Reyes Consulting',
  category: 'Professional services',
  w9_status: 'not_requested',
  total_spent: 450_000,
  invoice_count: 3,
  ...over,
});

const paid = (vendorId: string, amount: number, id = `i-${vendorId}-${amount}`): InvoiceRecord => ({
  id,
  vendor_id: vendorId,
  status: 'paid',
  amount,
});

describe('VendorObligationPanel', () => {
  it('does not turn 4,500 cents into a $4,500 threshold crossing', () => {
    const { container } = render(
      <VendorObligationPanel
        vendors={[vendor()]}
        invoices={[paid('v1', 4500)]}
        thresholdUsd={600}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('withholds a vendor total if any paid invoice has an invalid amount', () => {
    render(
      <VendorObligationPanel
        vendors={[vendor()]}
        invoices={[paid('v1', 70_000), paid('v1', Infinity)]}
      />,
    );
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.queryByText('$700')).not.toBeInTheDocument();
    expect(screen.getByText('unverified')).toBeInTheDocument();
    expect(screen.queryByText(/stored total with no invoices/)).not.toBeInTheDocument();
  });

  it('retains cents after summing paid invoice amounts', () => {
    render(
      <VendorObligationPanel
        vendors={[vendor()]}
        invoices={[paid('v1', 60_000), paid('v1', 123)]}
      />,
    );
    expect(screen.getByText('$601.23')).toBeInTheDocument();
    expect(screen.queryByText(/need a 1099|ready to file/i)).not.toBeInTheDocument();
  });

  it('names a vendor over the threshold with no W-9, and says what to do', () => {
    render(<VendorObligationPanel vendors={[vendor()]} invoices={[paid('v1', 450_000)]} />);
    expect(screen.getByTestId('vendor-obligation-panel')).toBeInTheDocument();
    expect(screen.getByText('A. Reyes Consulting')).toBeInTheDocument();
    expect(screen.getByText(/No W-9/)).toBeInTheDocument();
    expect(screen.getByText(/request one/i)).toBeInTheDocument();
  });

  it('marks spend that only comes from the stored total as unverified', () => {
    // A fixture with no paid invoice evidence.
    render(<VendorObligationPanel vendors={[vendor()]} invoices={[]} />);
    expect(screen.getByText(/Unverified spend/)).toBeInTheDocument();
    expect(screen.getByText('unverified')).toBeInTheDocument();
    expect(screen.getByText(/some spend totals are unverified/i)).toBeInTheDocument();
  });

  it('counts only PAID invoices toward the threshold, never pending bills', () => {
    render(
      <VendorObligationPanel
        vendors={[vendor({ total_spent: 9_999_900 })]}
        invoices={[
          paid('v1', 70_000),
          { id: 'p1', vendor_id: 'v1', status: 'pending', amount: 5_000_000 },
        ]}
        thresholdUsd={600}
      />,
    );
    // The vendor is over the line on the $700 actually paid, so it appears.
    // The figure must be $700 and not $50,700: a bill nobody has paid is not a
    // 1099 payment, and the stored total of $99,999 is not evidence either.
    expect(screen.getByText('$700')).toBeInTheDocument();
    expect(screen.queryByText('$50,700')).not.toBeInTheDocument();
    expect(screen.queryByText('$99,999')).not.toBeInTheDocument();
    expect(screen.getByText('invoiced')).toBeInTheDocument();
  });

  it('keeps a settled vendor out of the queue but counts it in the footer', () => {
    render(
      <VendorObligationPanel
        vendors={[vendor({ w9_status: 'received' })]}
        invoices={[paid('v1', 450_000)]}
        thresholdUsd={600}
      />,
    );
    expect(screen.queryByText(/No W-9/)).not.toBeInTheDocument();
    expect(screen.getByText(/1 with W-9 for review/)).toBeInTheDocument();
  });

  it('takes no space at all when there is nothing to say', () => {
    const { container } = render(
      <VendorObligationPanel
        vendors={[vendor({ w9_status: 'received', total_spent: 1_000 })]}
        invoices={[paid('v1', 1_000)]}
        thresholdUsd={600}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('applies the threshold it is given and states it', () => {
    render(
      <VendorObligationPanel
        vendors={[vendor()]}
        invoices={[paid('v1', 450_000)]}
        thresholdUsd={2000}
      />,
    );
    expect(screen.getByText(/Review threshold: \$2,000/)).toBeInTheDocument();
  });

  it('tells the reader to confirm with a CPA rather than implying it files anything', () => {
    render(<VendorObligationPanel vendors={[vendor()]} invoices={[paid('v1', 450_000)]} />);
    expect(
      screen.getByText(/confirm the payment year, currency and filing eligibility with your CPA/i),
    ).toBeInTheDocument();
  });
});
