// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CrmPledgeWithInstallments } from '@api/domains/donors/crmUniversalApi';
import { PledgeScheduleCard } from './PledgeScheduleCard';

afterEach(cleanup);

const SAMPLE_PLEDGE: CrmPledgeWithInstallments = {
  id: 'pledge-1',
  nonprofit_id: 'np-1',
  crm_contact_id: 'contact-1',
  crm_organization_id: null,
  legacy_pledge_id: null,
  pledge_title: '2026 Youth Arts Commitment',
  total_amount: 10000,
  currency: 'USD',
  pledged_date: '2026-01-10',
  expected_fulfillment_date: null,
  status: 'partially_fulfilled',
  fund_name: 'Youth Arts Fund',
  campaign_name: null,
  appeal_name: null,
  restriction_type: 'temporarily_restricted',
  is_conditional: true,
  condition_notes: 'Contingent on matching grant',
  created_by: null,
  created_at: '2026-01-10T00:00:00Z',
  updated_at: '2026-01-10T00:00:00Z',
  deleted_at: null,
  installments: [
    {
      id: 'inst-1',
      nonprofit_id: 'np-1',
      crm_pledge_id: 'pledge-1',
      sequence_number: 1,
      due_date: '2026-03-01',
      scheduled_amount: 5000,
      paid_amount: 5000,
      status: 'paid',
      paid_at: '2026-03-01T00:00:00Z',
      matched_donation_id: 'don-1',
      notes: null,
      created_at: '2026-01-10T00:00:00Z',
      updated_at: '2026-03-01T00:00:00Z',
      deleted_at: null,
    },
    {
      id: 'inst-2',
      nonprofit_id: 'np-1',
      crm_pledge_id: 'pledge-1',
      sequence_number: 2,
      due_date: '2026-09-01',
      scheduled_amount: 5000,
      paid_amount: 0,
      status: 'scheduled',
      paid_at: null,
      matched_donation_id: null,
      notes: null,
      created_at: '2026-01-10T00:00:00Z',
      updated_at: '2026-01-10T00:00:00Z',
      deleted_at: null,
    },
  ],
};

describe('PledgeScheduleCard', () => {
  it('renders pledge totals, honest Not recorded dates, and triggers payment recording', async () => {
    const onRecordPayment = vi.fn().mockResolvedValue(undefined);
    render(<PledgeScheduleCard pledge={SAMPLE_PLEDGE} onRecordPayment={onRecordPayment} />);

    expect(screen.getByText('2026 Youth Arts Commitment')).toBeTruthy();
    expect(screen.getByText('Conditional pledge')).toBeTruthy();
    expect(screen.getByText('$10,000.00')).toBeTruthy();
    expect(screen.getByText('50% fulfilled')).toBeTruthy();
    expect(screen.getByText('Not recorded')).toBeTruthy();
    expect(screen.getByText('Matched gift')).toBeTruthy();

    const payButton = screen.getByRole('button', { name: 'Record payment' });
    fireEvent.click(payButton);

    await waitFor(() => {
      expect(onRecordPayment).toHaveBeenCalledWith(SAMPLE_PLEDGE.installments[1]);
    });
  });

  it('renders empty state when no pledge is selected', () => {
    render(<PledgeScheduleCard pledge={null} />);
    expect(screen.getByText('No pledge selected')).toBeTruthy();
  });
});
