import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import OutboundApprovalQueue from './OutboundApprovalQueue';

const { listMock, pendingMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  pendingMock: vi.fn(),
}));

vi.mock('@api', () => ({
  volunteerEnquiryApi: {
    list: vi.fn().mockResolvedValue({ data: [], error: null }),
    confirm: vi.fn(),
    decline: vi.fn(),
  },
  coordinationLoopsApi: { forProposal: vi.fn(), receipt: vi.fn() },
  outboundMessagesApi: { listForNonprofit: listMock, getById: vi.fn() },
  outboundApprovalApi: {
    approveAndSend: vi.fn(),
    cancel: vi.fn(),
    stage: vi.fn(),
    listPendingWork: pendingMock,
    stageThankYou: vi.fn(),
    stageVolunteerConfirmation: vi.fn(),
  },
}));

const row = (overrides: Record<string, unknown>) => ({
  id: 'msg-x',
  nonprofit_id: 'org-1',
  tenant_id: 'org-1',
  kind: 'donor_thank_you',
  donation_id: null,
  crm_contact_id: null,
  profile_id: 'p-1',
  signup_id: null,
  subject: 'Subject',
  body: 'Body',
  provenance: {},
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
  ...overrides,
});

describe('OutboundApprovalQueue', () => {
  beforeEach(() => {
    listMock.mockReset();
    pendingMock.mockReset();
    // The owed-a-note list is its own surface with its own tests; keep it empty
    // here so these assertions stay about the approval queue.
    pendingMock.mockResolvedValue({ data: { gifts: [], signups: [] }, error: null });
  });

  it('renders pending cards and a failed section from one org-scoped read', async () => {
    listMock.mockResolvedValue({
      data: [
        row({ id: 'msg-1', subject: 'Awaiting one' }),
        row({ id: 'msg-2', status: 'failed', subject: 'Blocked one' }),
        row({ id: 'msg-3', status: 'sent', subject: 'Already gone' }),
      ],
      error: null,
    });

    render(<OutboundApprovalQueue nonprofitId="org-1" />);

    await waitFor(() => expect(screen.getByTestId('outbound-card-msg-1')).toBeTruthy());
    expect(listMock).toHaveBeenCalledWith('org-1');
    expect(screen.getByText('Failed sends')).toBeTruthy();
    expect(screen.getByTestId('outbound-card-msg-2')).toBeTruthy();
    expect(screen.queryByTestId('outbound-card-msg-3')).toBeNull();
  });

  it('renders the honest empty state when nothing awaits approval', async () => {
    listMock.mockResolvedValue({ data: [], error: null });

    render(<OutboundApprovalQueue nonprofitId="org-1" />);

    await waitFor(() => expect(screen.getByText(/Nothing is waiting on you/)).toBeTruthy());
    expect(screen.queryByText('Failed sends')).toBeNull();
  });

  it('surfaces a load error instead of pretending the queue is empty', async () => {
    listMock.mockResolvedValue({ data: [], error: { message: 'boom' } });

    render(<OutboundApprovalQueue nonprofitId="org-1" />);

    await waitFor(() => expect(screen.getByText('Could not load outbound messages.')).toBeTruthy());
  });
});
