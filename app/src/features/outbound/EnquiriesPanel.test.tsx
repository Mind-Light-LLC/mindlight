import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import EnquiriesPanel from './EnquiriesPanel';

const { listMock, confirmMock, declineMock, forProposalMock, receiptMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  confirmMock: vi.fn(),
  declineMock: vi.fn(),
  forProposalMock: vi.fn(),
  receiptMock: vi.fn(),
}));

vi.mock('@api', () => ({
  volunteerEnquiryApi: { list: listMock, confirm: confirmMock, decline: declineMock },
  coordinationLoopsApi: { forProposal: forProposalMock, receipt: receiptMock },
}));

const pending = {
  id: 'e-1',
  nonprofit_id: 'org-1',
  opportunity_id: 'op-1',
  opportunity_snapshot: { title: 'Saturday pantry', status: 'active' },
  name: 'Sam Volunteer',
  email: 'sam@example.org',
  note: 'Saturdays work for me.',
  status: 'pending',
  decided_by: null,
  decided_at: null,
  decision_note: null,
  created_at: '2026-09-14T18:00:00Z',
  updated_at: '2026-09-14T18:00:00Z',
};

describe('EnquiriesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listMock.mockResolvedValue({ data: [pending], error: null });
    confirmMock.mockResolvedValue({ data: {}, error: null });
    declineMock.mockResolvedValue({ data: {}, error: null });
  });

  it('shows a pending enquiry with the posting it asked about and the note', async () => {
    render(<EnquiriesPanel nonprofitId="org-1" onStaged={() => {}} />);
    await waitFor(() => expect(screen.getByText('Sam Volunteer')).toBeTruthy());
    expect(screen.getByText(/asked about Saturday pantry/)).toBeTruthy();
    expect(screen.getByText('Saturdays work for me.')).toBeTruthy();
  });

  it('confirm goes through the door and tells the queue a note was staged', async () => {
    const onStaged = vi.fn();
    render(<EnquiriesPanel nonprofitId="org-1" onStaged={onStaged} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onStaged).toHaveBeenCalled());
    expect(confirmMock).toHaveBeenCalledWith({ nonprofitId: 'org-1', enquiryId: 'e-1' });
  });

  it('decline goes through the door and stages nothing', async () => {
    const onStaged = vi.fn();
    render(<EnquiriesPanel nonprofitId="org-1" onStaged={onStaged} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    await waitFor(() =>
      expect(declineMock).toHaveBeenCalledWith({ nonprofitId: 'org-1', enquiryId: 'e-1' }),
    );
    expect(onStaged).not.toHaveBeenCalled();
  });

  it('shows the door refusal rather than hiding it', async () => {
    confirmMock.mockResolvedValue({
      data: null,
      error: new Error(
        'Deciding on a volunteer enquiry needs approval authority on this organization.',
      ),
    });
    render(<EnquiriesPanel nonprofitId="org-1" onStaged={() => {}} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('approval authority'),
    );
  });

  it('opens the receipt for the loop the enquiry opened', async () => {
    forProposalMock.mockResolvedValue({ data: { id: 'loop-1' }, error: null });
    receiptMock.mockResolvedValue({
      data: {
        receipt_version: 1,
        generated_at: '2026-09-14T19:00:00Z',
        loop: {
          id: 'loop-1',
          kind: 'volunteer_enquiry',
          status: 'open',
          outcome: null,
          bypassed: false,
          platform_staff_acted: false,
          opened_at: '2026-09-14T18:00:00Z',
          opened_clock: 3,
          completed_at: null,
          completed_clock: null,
        },
        organization: { id: 'org-1', name: 'All Peoples', ein: null },
        principal: {
          proposer: { name: 'Sam Volunteer', proposed_at: '2026-09-14T18:00:00Z' },
          decided_by: null,
          approved_by: null,
        },
        evidence: [
          {
            seq: 1,
            step: 'claimed',
            object: { table: 'nonprofit_admins', id: 'a' },
            principal_kind: 'org_member',
            actor_id: 'p',
            actor_is_platform_staff: false,
            request_role: null,
            door: null,
            trail_event_id: 'ev1',
            clock: 1,
            recorded_at: '2026-09-14T18:00:00Z',
            detail: {},
          },
          {
            seq: 3,
            step: 'proposed',
            object: { table: 'volunteer_enquiries', id: 'e-1' },
            principal_kind: 'external_actor',
            actor_id: null,
            actor_is_platform_staff: false,
            request_role: 'service_role',
            door: 'volunteer-enquiry',
            trail_event_id: 'ev3',
            clock: 3,
            recorded_at: '2026-09-14T18:00:01Z',
            detail: {},
          },
        ],
        action: null,
        outcome: { status: 'pending', updated_at: '2026-09-14T18:00:00Z' },
        completeness: {
          steps_present: ['claimed', 'proposed'],
          steps_missing: ['published', 'gated', 'approved', 'executed', 'recorded'],
          complete: false,
          counts_toward_gate: false,
        },
      },
      error: null,
    });
    render(<EnquiriesPanel nonprofitId="org-1" onStaged={() => {}} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Receipt' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Receipt' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Open. Waiting on: published'),
    );
    expect(receiptMock).toHaveBeenCalledWith('loop-1');
    expect(screen.getByText(/the outside person/)).toBeTruthy();
    expect(screen.getByText(/via volunteer-enquiry/)).toBeTruthy();
  });

  it('renders nothing at all when the organization has no enquiries', async () => {
    listMock.mockResolvedValue({ data: [], error: null });
    const { container } = render(<EnquiriesPanel nonprofitId="org-1" onStaged={() => {}} />);
    await waitFor(() => expect(listMock).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});
