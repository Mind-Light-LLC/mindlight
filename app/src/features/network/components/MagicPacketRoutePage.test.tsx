import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import {
  readMagicPacketByToken,
  replyToMagicPacket,
  type MagicPacketViewPayload,
} from '@api/domains/network/magicPacketApi';
import { MagicPacketRoutePage } from './MagicPacketRoutePage';

vi.mock('@api/domains/network/magicPacketApi', async () => {
  const actual = await vi.importActual<typeof import('@api/domains/network/magicPacketApi')>(
    '@api/domains/network/magicPacketApi',
  );
  return {
    ...actual,
    readMagicPacketByToken: vi.fn(),
    replyToMagicPacket: vi.fn(),
  };
});

const SAMPLE_PACKET: MagicPacketViewPayload = {
  threadId: 'thread-42',
  nonprofitId: 'nonprofit-oak',
  nonprofitName: 'Oak Street Community Services',
  ein: '94-1234567',
  packetTitle: 'Q4 Youth Literacy Sealed Packet',
  deliveryMode: 'live_time_bounded_room',
  status: 'opened',
  sentAt: '2026-12-06',
  expiresAt: '2026-12-20',
  redactionNotice: 'Excluded: individual donor PII, survivor/client identities, staff home data',
  sections: [
    {
      id: 'sec-1',
      heading: 'Verified Outcomes',
      body: '320 students completed the reading mentorship cohort.',
      citationIds: ['cit-1'],
    },
  ],
  citations: [
    {
      id: 'cit-1',
      label: 'Program outcome ledger',
      sourceSystem: 'Mind Light Governance Record',
      redactedSummary: 'Aggregated attendance summary with zero participant PII.',
      verifiedAt: '2026-12-05',
      documentSection: 'Verified Outcomes',
    },
  ],
  replies: [],
  canClaimWorkspace: true,
};

describe('MagicPacketRoutePage', () => {
  beforeEach(() => {
    vi.mocked(readMagicPacketByToken).mockReset();
    vi.mocked(replyToMagicPacket).mockReset();
  });

  it('loads sealed packet by :token without signup and submits clarification replies', async () => {
    vi.mocked(readMagicPacketByToken).mockResolvedValue({ data: SAMPLE_PACKET, error: null });
    vi.mocked(replyToMagicPacket).mockResolvedValue({
      data: {
        id: 'reply-1',
        authorLabel: 'Elena Torres, Program Officer',
        body: 'Can you confirm the cohort measurement window?',
        citationId: 'cit-1',
        createdAt: '2026-12-07T14:30:00Z',
      },
      error: null,
    });

    render(
      <MemoryRouter initialEntries={['/packet/magic-tok-123']}>
        <Routes>
          <Route path="/packet/:token" element={<MagicPacketRoutePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Q4 Youth Literacy Sealed Packet')).toBeInTheDocument();
    });
    expect(readMagicPacketByToken).toHaveBeenCalledWith('magic-tok-123');
    expect(screen.getByText('No signup required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Your name and role/i), {
      target: { value: 'Elena Torres, Program Officer' },
    });
    fireEvent.change(screen.getByLabelText(/Clarification message/i), {
      target: { value: 'Can you confirm the cohort measurement window?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send clarification/i }));

    await waitFor(() => {
      expect(replyToMagicPacket).toHaveBeenCalledWith({
        rawToken: 'magic-tok-123',
        authorName: 'Elena Torres, Program Officer',
        body: 'Can you confirm the cohort measurement window?',
        citationId: 'cit-1',
      });
    });
    expect(screen.getByText('Can you confirm the cohort measurement window?')).toBeInTheDocument();
  });

  it('renders unavailable state and retries on invalid or expired token', async () => {
    vi.mocked(readMagicPacketByToken)
      .mockResolvedValueOnce({ data: null, error: new Error('This link has expired.') })
      .mockResolvedValueOnce({ data: SAMPLE_PACKET, error: null });

    render(
      <MemoryRouter initialEntries={['/packet/expired-tok']}>
        <Routes>
          <Route path="/packet/:token" element={<MagicPacketRoutePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Sealed packet could not be opened')).toBeInTheDocument();
    });
    expect(screen.getByText('This link has expired.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await waitFor(() => {
      expect(screen.getByText('Q4 Youth Literacy Sealed Packet')).toBeInTheDocument();
    });
    expect(readMagicPacketByToken).toHaveBeenCalledTimes(2);
  });
});
