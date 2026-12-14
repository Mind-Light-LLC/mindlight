import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OutboundMessageRow } from '@api';
import OutboundApprovalCard from './OutboundApprovalCard';

const { approveMock, cancelMock } = vi.hoisted(() => ({
  approveMock: vi.fn(),
  cancelMock: vi.fn(),
}));

vi.mock('@api', () => ({
  outboundApprovalApi: { approveAndSend: approveMock, cancel: cancelMock, stage: vi.fn() },
  outboundMessagesApi: { listForNonprofit: vi.fn(), getById: vi.fn() },
}));

const MESSAGE: OutboundMessageRow = {
  id: 'msg-1',
  nonprofit_id: 'org-1',
  tenant_id: 'org-1',
  kind: 'donor_thank_you',
  donation_id: 'don-1',
  crm_contact_id: null,
  profile_id: null,
  signup_id: null,
  subject: 'Thank you for your gift',
  body: 'It funded a week of meals.',
  provenance: { donation: 'don-1' },
  status: 'staged',
  created_by: null,
  approved_by: null,
  approved_at: null,
  sent_at: null,
  created_at: '2026-08-12T00:00:00Z',
  updated_at: '2026-08-12T00:00:00Z',
  deleted_at: null,
  source_system: 'mindlight',
  source_record_id: null,
};

describe('OutboundApprovalCard', () => {
  beforeEach(() => {
    approveMock.mockReset();
    cancelMock.mockReset();
  });

  it('shows the kind and which linked record resolves the recipient', () => {
    render(<OutboundApprovalCard message={MESSAGE} nonprofitId="org-1" onChanged={vi.fn()} />);
    expect(screen.getByText('Donor thank-you')).toBeTruthy();
    expect(screen.getByText('Donor on the linked gift')).toBeTruthy();
  });

  it('sends the human-edited subject and body, then refreshes the queue', async () => {
    approveMock.mockResolvedValue({ data: { message: {} }, error: null });
    const onChanged = vi.fn();
    render(<OutboundApprovalCard message={MESSAGE} nonprofitId="org-1" onChanged={onChanged} />);

    fireEvent.change(screen.getByDisplayValue('Thank you for your gift'), {
      target: { value: 'Thank you, truly' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve and send' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(approveMock).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      messageId: 'msg-1',
      subject: 'Thank you, truly',
      body: 'It funded a week of meals.',
    });
  });

  it('surfaces an action error and does not refresh', async () => {
    approveMock.mockResolvedValue({ data: null, error: 'Approval authority required.' });
    const onChanged = vi.fn();
    render(<OutboundApprovalCard message={MESSAGE} nonprofitId="org-1" onChanged={onChanged} />);

    fireEvent.click(screen.getByRole('button', { name: 'Approve and send' }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBeTruthy());
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('cancel goes through the edge action, never a table write', async () => {
    cancelMock.mockResolvedValue({ data: { message: {} }, error: null });
    const onChanged = vi.fn();
    render(<OutboundApprovalCard message={MESSAGE} nonprofitId="org-1" onChanged={onChanged} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(cancelMock).toHaveBeenCalledWith({ nonprofitId: 'org-1', messageId: 'msg-1' });
  });

  it('shows the send failure reason on a failed card', () => {
    const failed: OutboundMessageRow = {
      ...MESSAGE,
      status: 'failed',
      provenance: { send: { detail: 'Recipient is on the suppression list.' } },
    };
    render(<OutboundApprovalCard message={failed} nonprofitId="org-1" onChanged={vi.fn()} />);
    expect(screen.getByText('Recipient is on the suppression list.')).toBeTruthy();
  });
});
