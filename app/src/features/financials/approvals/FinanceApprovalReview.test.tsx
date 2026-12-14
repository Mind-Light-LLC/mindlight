import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeApprovalApi, type FinanceApprovalState } from '@api/domains/approvals';
import { FinanceApprovalReview } from './FinanceApprovalReview';

vi.mock('@api/domains/approvals', () => ({
  financeApprovalApi: { getState: vi.fn(), recordDecision: vi.fn() },
}));

const subject = { nonprofitId: 'org-a', entityType: 'invoice' as const, entityId: 'invoice-a' };
const state = (patch: Partial<FinanceApprovalState> = {}): FinanceApprovalState => ({
  nonprofit_id: subject.nonprofitId,
  entity_type: 'invoice',
  entity_id: subject.entityId,
  revision: 3,
  content_hash: 'a'.repeat(64),
  policy_revision: 2,
  policy_hash: 'b'.repeat(64),
  currency: 'USD',
  policy_currency: 'USD',
  threshold_minor_units: 10000,
  required_approvals: 2,
  distinct_approvers: true,
  amount_cents: 25000,
  approval_count: 1,
  actor_decision: null,
  approved: false,
  rejected: false,
  block_reason: null,
  content: {
    version: 1,
    entity_type: 'invoice',
    vendor_revision: 1,
    subject: {
      id: subject.entityId,
      nonprofit_id: subject.nonprofitId,
      vendor_id: 'vendor-a',
      created_by: 'author-a',
      amount: 25000,
      currency: 'USD',
      description: 'Workshop lighting',
      notes: 'Approved project budget',
      business_unit: 'Education',
      invoice_number: 'INV-2026-09',
      invoice_date: '2026-09-01',
      due_date: '2026-09-30',
      expense_category: 'production',
      fund_id: 'fund-a',
      grant_id: null,
      attachment_url: 'https://example.org/invoice.pdf',
    },
    vendor: {
      id: 'vendor-a',
      nonprofit_id: subject.nonprofitId,
      name: 'Canonical Lighting',
      category: 'creative_services',
      contact_name: 'Alex',
      contact_email: 'alex@example.org',
      contact_phone: null,
      payment_terms: 'net_30',
      w9_status: 'on_file',
      notes: null,
      is_active: true,
    },
  },
  ...patch,
});
type Reply = { data: FinanceApprovalState | null; error: Error | null };
function deferred() {
  let resolve!: (reply: Reply) => void;
  const promise = new Promise<Reply>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const read = vi.mocked(financeApprovalApi.getState);
const record = vi.mocked(financeApprovalApi.recordDecision);
const approve = () => screen.getByRole('button', { name: 'Approve' });
const reload = () => fireEvent.click(screen.getByRole('button', { name: 'Reload review' }));

beforeEach(() => {
  vi.resetAllMocks();
  read.mockResolvedValue({ data: state(), error: null });
  record.mockResolvedValue({
    data: state({ approval_count: 2, approved: true, actor_decision: 'approve' }),
    error: null,
  });
});

describe('Finance approval review', () => {
  it('signs the canonical details and versions actually displayed without a second read', async () => {
    render(<FinanceApprovalReview subject={subject} />);
    expect(await screen.findByText('Canonical Lighting')).toBeInTheDocument();
    expect(screen.getByText('USD 250.00')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 approvals')).toBeInTheDocument();
    fireEvent.click(approve());
    await waitFor(() =>
      expect(record).toHaveBeenCalledWith({
        ...subject,
        expectedRevision: 3,
        expectedContentHash: 'a'.repeat(64),
        expectedPolicyRevision: 2,
        expectedPolicyHash: 'b'.repeat(64),
        decision: 'approve',
      }),
    );
    expect(await screen.findByText('2 of 2 approvals')).toBeInTheDocument();
    expect(approve()).toBeDisabled();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('requires an explicit reason for rejection and retains the server decision', async () => {
    record.mockResolvedValue({
      data: state({ rejected: true, actor_decision: 'reject' }),
      error: null,
    });
    render(<FinanceApprovalReview subject={subject} />);
    await screen.findByText('1 of 2 approvals');
    const reject = screen.getByRole('button', { name: 'Reject' });
    expect(reject).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Reason for rejection'), {
      target: { value: '  Wrong amount  ' },
    });
    fireEvent.click(reject);
    await waitFor(() =>
      expect(record).toHaveBeenCalledWith(
        expect.objectContaining({ decision: 'reject', note: 'Wrong amount' }),
      ),
    );
    expect(await screen.findByText('Rejected')).toBeInTheDocument();
    expect(approve()).toBeDisabled();
  });

  it('preserves a stale refusal and requires review of a freshly loaded snapshot', async () => {
    record.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('Invoice changed'), { code: '40001' }),
    });
    render(<FinanceApprovalReview subject={subject} />);
    await screen.findByText('1 of 2 approvals');
    fireEvent.click(approve());
    expect(await screen.findByRole('alert')).toHaveTextContent('Invoice changed');
    expect(approve()).toBeDisabled();
    expect(read).toHaveBeenCalledTimes(1);
    read.mockResolvedValue({
      data: state({ revision: 4, content_hash: 'c'.repeat(64), approval_count: 0 }),
      error: null,
    });
    reload();
    await screen.findByText('0 of 2 approvals');
    record.mockResolvedValue({
      data: state({ revision: 4, actor_decision: 'approve' }),
      error: null,
    });
    fireEvent.click(approve());
    await waitFor(() =>
      expect(record).toHaveBeenLastCalledWith(
        expect.objectContaining({ expectedRevision: 4, expectedContentHash: 'c'.repeat(64) }),
      ),
    );
  });

  it('does not post again after a lost response when reload reveals a recorded decision', async () => {
    record.mockRejectedValue(new Error('Connection lost'));
    render(<FinanceApprovalReview subject={subject} />);
    await screen.findByText('1 of 2 approvals');
    fireEvent.click(approve());
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection lost');
    read.mockResolvedValue({
      data: state({ actor_decision: 'approve', approval_count: 2, approved: true }),
      error: null,
    });
    reload();
    await screen.findByText('2 of 2 approvals');
    fireEvent.click(approve());
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('reports null read and write responses as failures', async () => {
    read.mockResolvedValueOnce({ data: null, error: null });
    render(<FinanceApprovalReview subject={subject} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No approval state returned');
    expect(screen.queryByText('0 of 2 approvals')).not.toBeInTheDocument();
    reload();
    await screen.findByText('1 of 2 approvals');
    record.mockResolvedValue({ data: null, error: null });
    fireEvent.click(approve());
    expect(await screen.findByRole('alert')).toHaveTextContent('No approval state returned');
    expect(approve()).toBeDisabled();
  });

  it('suppresses a second click while the first decision is pending', async () => {
    const pending = deferred();
    record.mockReturnValue(pending.promise);
    render(<FinanceApprovalReview subject={subject} />);
    await screen.findByText('1 of 2 approvals');
    fireEvent.click(approve());
    fireEvent.click(approve());
    expect(record).toHaveBeenCalledTimes(1);
    await act(async () =>
      pending.resolve({ data: state({ actor_decision: 'approve' }), error: null }),
    );
  });

  it('does not expose an old organization read after switching organizations', async () => {
    const pending = deferred();
    read
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ data: null, error: new Error('Current organization unavailable') });
    const { rerender } = render(<FinanceApprovalReview subject={subject} />);
    rerender(<FinanceApprovalReview subject={{ ...subject, nonprofitId: 'org-b' }} />);
    await screen.findByRole('alert');
    await act(async () => pending.resolve({ data: state(), error: null }));
    expect(screen.getByRole('alert')).toHaveTextContent('Current organization unavailable');
    expect(screen.queryByText('Canonical Lighting')).not.toBeInTheDocument();
  });

  it('ignores an old decision response and callback after switching subjects', async () => {
    const pending = deferred();
    record.mockReturnValue(pending.promise);
    const onRecorded = vi.fn();
    const { rerender } = render(
      <FinanceApprovalReview subject={subject} onRecorded={onRecorded} />,
    );
    await screen.findByText('1 of 2 approvals');
    fireEvent.click(approve());
    read.mockResolvedValue({ data: null, error: new Error('Other invoice unavailable') });
    rerender(
      <FinanceApprovalReview
        subject={{ ...subject, entityId: 'invoice-b' }}
        onRecorded={onRecorded}
      />,
    );
    await screen.findByRole('alert');
    await act(async () => pending.resolve({ data: state({ approved: true }), error: null }));
    expect(onRecorded).not.toHaveBeenCalled();
    expect(screen.queryByText('Canonical Lighting')).not.toBeInTheDocument();
  });

  it('keeps a confirmed decision when a subsequent list refresh fails', async () => {
    render(
      <FinanceApprovalReview
        subject={subject}
        onRecorded={async () => {
          throw new Error('List refresh failed');
        }}
      />,
    );
    await screen.findByText('1 of 2 approvals');
    fireEvent.click(approve());
    expect(await screen.findByText('2 of 2 approvals')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Decision recorded');
    expect(approve()).toBeDisabled();
  });

  it('refuses a response whose canonical subject belongs to another organization', async () => {
    const wrong = state();
    wrong.content.subject.nonprofit_id = 'other-org';
    read.mockResolvedValue({ data: wrong, error: null });
    render(<FinanceApprovalReview subject={subject} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Approval state does not match');
    expect(screen.queryByText('Canonical Lighting')).not.toBeInTheDocument();
    expect(record).not.toHaveBeenCalled();
  });
});
