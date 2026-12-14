import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { pickCalendarDate } from '@components/ui/pickCalendarDate';
import AwardToBooksSection from './AwardToBooksSection';

const { mockRecordAwardRpc, mockRecordAuditEvent } = vi.hoisted(() => ({
  mockRecordAwardRpc: vi.fn(),
  mockRecordAuditEvent: vi.fn(),
}));

vi.mock('@api', () => ({
  recordGrantAwardRpc: (input: Record<string, unknown>) => mockRecordAwardRpc(input),
  grantAuditEventsApi: {
    recordEvent: (payload: Record<string, unknown>) => mockRecordAuditEvent(payload),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockRecordAuditEvent.mockResolvedValue({ error: null });
  mockRecordAwardRpc.mockResolvedValue({
    data: {
      application: {
        id: 'app-1',
        nonprofit_id: 'org-1',
        status: 'awarded',
        funder_name: 'James Irvine Foundation',
        title: 'Youth Arts 2027',
        grant_name: 'Youth Arts 2027',
        submitted_date: '2026-11-15T00:00:00Z',
        decision_date: '2027-01-10T00:00:00Z',
        approved_by_user: 'u-1',
        approved_at: '2026-11-14T00:00:00Z',
        project_period_start: '2027-02-01',
        project_period_end: '2028-01-31',
        amount_requested: 75000,
        amount_awarded: 75000,
        restriction_type: 'temporarily_restricted',
        fund_id: 'fund-1',
      },
      fund: {
        id: 'fund-1',
        nonprofit_id: 'org-1',
        name: 'Youth Arts 2027',
        type: 'temporarily',
        balance: 75000,
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'purpose',
      },
      transaction: {
        id: 'tx-1',
        nonprofit_id: 'org-1',
        source: 'grant',
        external_id: 'grant-award:app-1',
        transaction_type: 'income',
        transaction_date: '2027-01-10',
        amount: 75000,
        currency: 'USD',
        fund_type: 'temporarily_restricted',
        category: 'grant_revenue',
        grant_id: 'app-1',
        status: 'approved',
      },
      milestones: [
        {
          id: 'ms-1',
          application_id: 'app-1',
          title: 'Youth Arts 2027 compliance report (Program Restricted)',
          description: 'Restriction: Program Restricted',
          due_date: '2028-02-28',
          status: 'pending',
        },
      ],
    },
    error: null,
  });
});

describe('AwardToBooksSection', () => {
  it('shows an honest disabled state when no organization is in scope', () => {
    render(
      <AwardToBooksSection applicationId="app-1" nonprofitId={null} title="Youth Arts 2027" />,
    );
    expect(
      screen.getByText(/Select an organization before recording an award to the books/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('record-award-to-books-btn')).toBeNull();
  });

  it('validates positive amount and coherent project period dates before calling RPC', async () => {
    render(
      <AwardToBooksSection applicationId="app-1" nonprofitId="org-1" title="Youth Arts 2027" />,
    );

    fireEvent.click(screen.getByTestId('record-award-to-books-btn'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Enter a positive award amount/i);
    expect(mockRecordAwardRpc).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Award amount'), { target: { value: '75000' } });
    pickCalendarDate(screen.getByLabelText('Project period start'), '2027-06-01');
    pickCalendarDate(screen.getByLabelText('Project period end'), '2027-05-01');
    fireEvent.click(screen.getByTestId('record-award-to-books-btn'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Project period end date must be on or after the start date/i,
    );
    expect(mockRecordAwardRpc).not.toHaveBeenCalled();
  });

  it('records an award via recordGrantAwardRpc and displays ledger, fund, and compliance milestone receipt', async () => {
    const onAwardRecorded = vi.fn();
    render(
      <AwardToBooksSection
        applicationId="app-1"
        nonprofitId="org-1"
        title="Youth Arts 2027"
        onAwardRecorded={onAwardRecorded}
      />,
    );

    fireEvent.change(screen.getByLabelText('Award amount'), { target: { value: '75000' } });
    pickCalendarDate(screen.getByLabelText('Award date'), '2027-01-10');
    pickCalendarDate(screen.getByLabelText('Project period start'), '2027-02-01');
    pickCalendarDate(screen.getByLabelText('Project period end'), '2028-01-31');
    pickCalendarDate(screen.getByLabelText('Compliance report due date'), '2028-02-28');

    fireEvent.click(screen.getByTestId('record-award-to-books-btn'));

    await waitFor(() =>
      expect(mockRecordAwardRpc).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        applicationId: 'app-1',
        title: 'Youth Arts 2027',
        grantName: 'Youth Arts 2027',
        amountAwarded: 75000,
        restriction: 'program_restricted',
        awardDate: '2027-01-10',
        projectPeriodStart: '2027-02-01',
        projectPeriodEnd: '2028-01-31',
        reportDueDate: '2028-02-28',
      }),
    );

    const receipt = await screen.findByTestId('award-to-books-receipt');
    expect(receipt).toHaveTextContent(
      /Booked \$75,000\.00 grant revenue into fund Youth Arts 2027/,
    );
    expect(receipt).toHaveTextContent(/due 2028-02-28/);
    expect(onAwardRecorded).toHaveBeenCalledTimes(1);
    expect(mockRecordAuditEvent).toHaveBeenCalledTimes(1);
  });

  it('surfaces RPC failures without showing a fake receipt', async () => {
    mockRecordAwardRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'Financial command center access is required.' },
    });

    render(
      <AwardToBooksSection applicationId="app-1" nonprofitId="org-1" title="Youth Arts 2027" />,
    );
    fireEvent.change(screen.getByLabelText('Award amount'), { target: { value: '50000' } });
    fireEvent.click(screen.getByTestId('record-award-to-books-btn'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Could not record grant award: Financial command center access is required/,
    );
    expect(screen.queryByTestId('award-to-books-receipt')).toBeNull();
  });
});
