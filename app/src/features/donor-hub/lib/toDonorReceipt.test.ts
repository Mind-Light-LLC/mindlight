import { describe, expect, it } from 'vitest';
import type { DonorDonationRow } from '../types';
import { doneeFromRow, toDonorReceipt } from './toDonorReceipt';

const baseRow = (overrides: Partial<DonorDonationRow> = {}): DonorDonationRow =>
  ({
    id: 'aabbccdd-1122-3344-5566-778899aabbcc',
    amount: 50,
    currency: 'usd',
    created_at: '2026-05-02T10:00:00Z',
    received_date: '2026-05-03',
    status: 'completed',
    donor_name: 'Dana Donor',
    donor_email: 'dana@example.org',
    payment_method: 'card',
    stripe_payment_intent_id: 'pi_123',
    deductible_amount: 45,
    nonprofit_id: 'np-1',
    nonprofits: {
      name: 'River Cleanup Collective',
      logo_url: null,
      ein: '12-3456789',
      mailing_address: '12 River Rd, Sacramento, CA',
    },
    ...overrides,
  }) as DonorDonationRow;

describe('toDonorReceipt', () => {
  it('maps a donation row field-by-field to the generateDonationReceiptPDF input shape', () => {
    expect(toDonorReceipt(baseRow())).toEqual({
      id: 'aabbccdd-1122-3344-5566-778899aabbcc',
      receipt_number: 'ML-AABBCCDD11',
      amount: 50,
      currency: 'usd',
      created_at: '2026-05-02T10:00:00Z',
      donation_date: '2026-05-03',
      donor_name: 'Dana Donor',
      donor_email: 'dana@example.org',
      payment_method: 'card',
      stripe_payment_id: 'pi_123',
      tax_deductible_amount: 45,
      tax_year: 2026,
      nonprofit_name: 'River Cleanup Collective',
      nonprofit_ein: '12-3456789',
      nonprofit_address: '12 River Rd, Sacramento, CA',
    });
  });

  it('uses the ML- receipt-number scheme from the row id and a safe fallback without one', () => {
    expect(toDonorReceipt(baseRow()).receipt_number).toMatch(/^ML-[A-Z0-9]{10}$/);
    expect(toDonorReceipt(baseRow({ id: '' })).receipt_number).toBe('ML-RECEIPT');
  });

  it('prefers received_date over created_at for the donation date and tax year', () => {
    const receivedOnly = toDonorReceipt(
      baseRow({ received_date: '2025-12-30', created_at: '2026-05-02T10:00:00Z' }),
    );
    expect(receivedOnly.donation_date).toBe('2025-12-30');
    expect(receivedOnly.tax_year).toBe(2025);

    const createdFallback = toDonorReceipt(baseRow({ received_date: null }));
    expect(createdFallback.donation_date).toBe('2026-05-02T10:00:00Z');
    expect(createdFallback.tax_year).toBe(2026);
  });

  it('returns null donation_date and tax_year when the row carries no dates', () => {
    const receipt = toDonorReceipt(
      baseRow({ received_date: null, created_at: null as unknown as string }),
    );
    expect(receipt.donation_date).toBeNull();
    expect(receipt.tax_year).toBeNull();
  });

  it('falls back to the full amount when deductible_amount is null and to usd when currency is null', () => {
    const receipt = toDonorReceipt(baseRow({ deductible_amount: null, currency: null }));
    expect(receipt.tax_deductible_amount).toBe(50);
    expect(receipt.currency).toBe('usd');
  });

  it('passes nulls through for a missing nonprofits join (no invented donee detail)', () => {
    const receipt = toDonorReceipt(baseRow({ nonprofits: null }));
    expect(receipt.nonprofit_name).toBeNull();
    expect(receipt.nonprofit_ein).toBeNull();
    expect(receipt.nonprofit_address).toBeNull();
  });
});

describe('doneeFromRow', () => {
  it('builds the donee block from the join and maps mailing_address to address', () => {
    expect(doneeFromRow(baseRow())).toEqual({
      id: 'np-1',
      name: 'River Cleanup Collective',
      ein: '12-3456789',
      address: '12 River Rd, Sacramento, CA',
    });
  });

  it('is null-safe on a missing join while keeping the nonprofit id for export tracking', () => {
    expect(doneeFromRow(baseRow({ nonprofits: null }))).toEqual({
      id: 'np-1',
      name: null,
      ein: null,
      address: null,
    });
  });

  it('passes through partial joins (org without ein or mailing address)', () => {
    const row = baseRow({
      nonprofits: {
        name: 'Org Without Paper Trail',
        logo_url: null,
        ein: null,
        mailing_address: null,
      },
    });
    expect(doneeFromRow(row)).toEqual({
      id: 'np-1',
      name: 'Org Without Paper Trail',
      ein: null,
      address: null,
    });
  });
});
