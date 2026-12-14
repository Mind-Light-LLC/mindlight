import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PhilPrincipalBriefCard from './PhilPrincipalBriefCard';
import { DonorLiveChatDock } from '../pages/GivingHomePage';
import type { DonorDonationRow } from '../types';

const donorTurnMock = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  philDonorTurn: donorTurnMock,
}));

const makeDonation = (id: string, nonprofitId: string, amount = 2500): DonorDonationRow =>
  ({
    id,
    amount,
    status: 'completed',
    created_at: '2026-09-14T12:00:00Z',
    donor_email: 'donor@example.com',
    donor_name: 'Alex Supporter',
    is_anonymous: false,
    is_recurring: false,
    message: null,
    nonprofit_id: nonprofitId,
    payment_intent_id: `pi_${id}`,
    user_id: 'u-donor-1',
    nonprofits: {
      name: 'Narika',
      logo_url: null,
      ein: '94-3167890',
      mailing_address: 'Fremont, CA',
    },
  }) as unknown as DonorDonationRow;

const sampleDonation = makeDonation('9041abcd-1234-5678-9012-abcdef123456', 'np-narika');

const makeEnvelope = (text: string, sessionId = 'conv-live-1', runId = 'cid-1') => ({
  version: 'PhilV3Envelope',
  status: 'completed',
  skill: { name: 'assist', version: '3.0', approvalClass: 'read_only' },
  message: {
    text,
    reasoningSummary: null,
    evidence: {
      citations: [],
      verdict: {
        enforced: false,
        ok: true,
        reason: null,
        factualClaimCount: 0,
        citedClaimCount: 0,
        valueFidelity: {
          enforced: false,
          resolved: false,
          ok: true,
          claims: [],
          divergentClaimKeys: [],
        },
      },
    },
  },
  artifacts: { taskActions: [], draftAction: null, cards: [] },
  meta: {
    runId,
    sessionId,
    channel: 'web',
    modelId: null,
    provider: 'anthropic',
    latencyMs: 95,
  },
});

describe('PhilPrincipalBriefCard', () => {
  it('renders honest zero-gift state when no completed donations exist (dark default)', () => {
    render(<PhilPrincipalBriefCard donations={[]} />);

    expect(screen.getByTestId('phil-principal-brief-card')).toBeTruthy();
    expect(screen.getByTestId('phil-donor-response')).toHaveTextContent(
      'No completed gifts are recorded on this account yet',
    );
    expect(screen.queryByTestId('phil-donor-live-chat')).toBeNull();
  });

  it('renders verified gift progress, tax receipt facts, and volunteer lens isolation (dark default)', () => {
    render(<PhilPrincipalBriefCard donations={[sampleDonation]} />);

    expect(screen.getByTestId('phil-donor-response')).toHaveTextContent('$2,500.00');
    expect(screen.getByTestId('phil-donor-response')).toHaveTextContent('Narika');
    expect(screen.getByTestId('phil-donor-response')).toHaveTextContent('94-3167890');

    fireEvent.click(screen.getByTestId('phil-donor-prompt-receipt'));
    expect(screen.getByTestId('phil-donor-response')).toHaveTextContent(
      '[fact:donor-receipt-ledger]',
    );

    fireEvent.click(screen.getByTestId('phil-lens-volunteer'));
    expect(screen.getByTestId('phil-volunteer-response')).toHaveTextContent(
      'Volunteer Principal Mode',
    );
    expect(screen.getByTestId('phil-volunteer-response')).toHaveTextContent(
      '[fact:principal-boundary-volunteer]',
    );
  });

  it('renders live donor chat slot, preserves sessionId, extracts Every.org CTA, and handles errors', async () => {
    donorTurnMock.mockReset();
    let resolveTurn: ((val: unknown) => void) | null = null;
    donorTurnMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveTurn = resolve;
        }),
    );

    render(
      <PhilPrincipalBriefCard
        donations={[sampleDonation]}
        liveChatSlot={<DonorLiveChatDock donations={[sampleDonation]} />}
      />,
    );

    expect(screen.getByTestId('phil-donor-live-chat')).toBeInTheDocument();
    expect(screen.getByTestId('phil-donor-live-empty')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('phil-donor-starter-tax'));
    expect(screen.getByTestId('phil-donor-live-loading')).toBeInTheDocument();

    resolveTurn?.({
      envelope: makeEnvelope(
        'Your 2026 deductible total is $2,500.00 across Narika. Give again here: https://www.every.org/943167890?amount=250#donate',
        'sess-donor-99',
        'cid-1',
      ),
      error: null,
    });

    await waitFor(() =>
      expect(screen.getByText(/Your 2026 deductible total is \$2,500\.00/i)).toBeInTheDocument(),
    );
    expect(screen.getByTestId('phil-donor-giving-cta')).toHaveAttribute(
      'href',
      'https://www.every.org/943167890?amount=250#donate',
    );
    expect(donorTurnMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ nonprofitId: 'np-narika', conversationId: null }),
    );

    donorTurnMock.mockResolvedValueOnce({
      envelope: null,
      error: new Error('Temporary Phil connection issue'),
    });
    const input = screen.getByLabelText(/ask phil about your giving/i);
    fireEvent.change(input, { target: { value: 'Show program updates' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() =>
      expect(screen.getByTestId('phil-donor-live-error')).toHaveTextContent(
        'Temporary Phil connection issue',
      ),
    );
    expect(donorTurnMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ nonprofitId: 'np-narika', conversationId: 'sess-donor-99' }),
    );
  });

  it('passes null nonprofitId for multi-org donor portfolios in live mode', async () => {
    donorTurnMock.mockReset().mockResolvedValueOnce({
      envelope: makeEnvelope('Portfolio summary ready.', 'sess-multi', 'cid-2'),
      error: null,
    });

    const multi = [makeDonation('d-1', 'np-narika'), makeDonation('d-2', 'np-river')];
    render(
      <PhilPrincipalBriefCard
        donations={multi}
        liveChatSlot={<DonorLiveChatDock donations={multi} />}
      />,
    );

    fireEvent.click(screen.getByTestId('phil-donor-starter-impact'));
    await waitFor(() => expect(screen.getByText(/Portfolio summary ready/i)).toBeInTheDocument());
    expect(donorTurnMock).toHaveBeenCalledWith(expect.objectContaining({ nonprofitId: null }));
  });
});
