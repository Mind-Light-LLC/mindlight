import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listPending = vi.fn();

vi.mock('@api', () => ({
  fieldProposalReviewApi: {
    listPending: (...args: unknown[]) => listPending(...args),
    accept: vi.fn(),
    reject: vi.fn(),
  },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    permission: vi.fn(),
    partial: vi.fn(),
  }),
}));

import FieldReportReviewQueue from './FieldReportReviewQueue';

const PROPOSAL = {
  id: 'p1',
  nonprofit_id: 'np-1',
  program_id: 'prog-1',
  channel_id: 'ch-1',
  message_id: 'm-1',
  kind: 'outcome_report' as const,
  proposed: {
    summary: 'Installed the filtration system in Kijani. 436 residents now have access.',
    suggestedValue: 436,
    suggestedUnit: 'residents',
    metricName: null as null,
    occurredAt: '2026-09-02T10:00:00.000Z',
  },
  evidence: {
    body: 'Installed the filtration system in Kijani. 436 residents now have access.',
    mediaUrl: null,
    phone: '+15550000000',
    workerName: 'Amina',
    channel: 'sms',
    derivation: 'Suggested 436 residents from the one integer in the message.',
  },
  confidence: 'low' as const,
  status: 'pending' as const,
  created_at: '2026-09-02T10:00:00.000Z',
};

describe('FieldReportReviewQueue states', () => {
  beforeEach(() => {
    listPending.mockReset();
  });

  it('renders a loading state before the read resolves, not an empty state', async () => {
    listPending.mockReturnValue(new Promise(() => {}));
    render(<FieldReportReviewQueue nonprofitId="np-1" />);
    expect(screen.queryByText(/no field reports waiting/i)).toBeNull();
  });

  it('renders an error state when the read fails, never "no reports"', async () => {
    listPending.mockResolvedValue({ data: null, error: { message: 'boom' } });
    render(<FieldReportReviewQueue nonprofitId="np-1" />);
    await waitFor(() => {
      expect(screen.getByText(/could not be loaded/i)).toBeTruthy();
    });
    expect(screen.queryByText(/no field reports waiting/i)).toBeNull();
  });

  it('distinguishes nobody-enrolled from nothing-reported', async () => {
    listPending.mockResolvedValue({ data: { proposals: [] }, error: null });
    render(<FieldReportReviewQueue nonprofitId="np-1" enrolledWorkerCount={0} />);
    await waitFor(() => {
      expect(screen.getByText(/nothing can arrive here/i)).toBeTruthy();
    });
    // The wiring gap must never be reported as the team having reported nothing.
    expect(screen.queryByText(/no field reports waiting/i)).toBeNull();
  });

  it('renders empty only when the source is wired and answered nothing', async () => {
    listPending.mockResolvedValue({ data: { proposals: [] }, error: null });
    render(<FieldReportReviewQueue nonprofitId="np-1" enrolledWorkerCount={3} />);
    await waitFor(() => {
      expect(screen.getByText(/no field reports waiting/i)).toBeTruthy();
    });
  });

  it('renders a card per pending report', async () => {
    listPending.mockResolvedValue({ data: { proposals: [PROPOSAL] }, error: null });
    render(<FieldReportReviewQueue nonprofitId="np-1" enrolledWorkerCount={1} />);
    await waitFor(() => {
      expect(screen.getByTestId('field-report-card')).toBeTruthy();
    });
  });

  it('shows the worker message verbatim rather than a paraphrase', async () => {
    listPending.mockResolvedValue({ data: { proposals: [PROPOSAL] }, error: null });
    render(<FieldReportReviewQueue nonprofitId="np-1" enrolledWorkerCount={1} />);
    await waitFor(() => {
      expect(screen.getByText(PROPOSAL.proposed.summary)).toBeTruthy();
    });
  });

  it('leaves the metric name empty even when a value was suggested', async () => {
    listPending.mockResolvedValue({ data: { proposals: [PROPOSAL] }, error: null });
    render(<FieldReportReviewQueue nonprofitId="np-1" enrolledWorkerCount={1} />);
    const field = (await screen.findByLabelText(/what does this measure/i)) as HTMLInputElement;
    expect(field.value).toBe('');
  });

  it('prefills the suggested value and marks it unconfirmed', async () => {
    listPending.mockResolvedValue({ data: { proposals: [PROPOSAL] }, error: null });
    render(<FieldReportReviewQueue nonprofitId="np-1" enrolledWorkerCount={1} />);
    const value = (await screen.findByLabelText(/measured value/i)) as HTMLInputElement;
    expect(value.value).toBe('436');
    expect(screen.getByText(/not confirmed/i)).toBeTruthy();
  });
});
