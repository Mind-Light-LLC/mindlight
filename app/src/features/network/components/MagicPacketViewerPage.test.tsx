import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MagicPacketViewerPage } from './MagicPacketViewerPage';
import type { MagicPacketViewPayload } from '@api/domains/network/magicPacketApi';

const SAMPLE_PACKET: MagicPacketViewPayload = {
  threadId: 'thread-1',
  nonprofitId: 'mind-light-test-nonprofit',
  nonprofitName: 'Oak Street Community Services',
  ein: '94-1234567',
  packetTitle: '2026 Youth Literacy Sealed Packet',
  deliveryMode: 'live_time_bounded_room',
  status: 'opened',
  sentAt: '2026-12-06',
  expiresAt: '2026-12-20',
  redactionNotice: 'Excluded: individual donor PII, survivor/client identities, staff home data',
  sections: [
    {
      id: 'sec-1',
      heading: 'Program Outcomes Summary',
      body: 'Served 420 students across three neighborhood reading hubs in FY2026.',
      citationIds: ['cit-1', 'cit-2'],
    },
  ],
  citations: [
    {
      id: 'cit-1',
      label: 'FY2026 Form 990 Part III',
      sourceSystem: 'IRS Filing Vault',
      redactedSummary: 'Verified $1.85M annual revenue with 84% program expense ratio.',
      verifiedAt: '2026-11-15',
      documentSection: 'Program Outcomes Summary',
    },
    {
      id: 'cit-2',
      label: 'Q3 Attendance Ledger (Aggregate)',
      sourceSystem: 'Programs Workspace',
      redactedSummary: '420 unique youth participants; individual student names redacted.',
      verifiedAt: '2026-12-01',
      documentSection: 'Program Outcomes Summary',
    },
  ],
  replies: [],
  canClaimWorkspace: true,
};

describe('MagicPacketViewerPage', () => {
  it('renders split US-Letter sheet, clickable redacted citations, 1-click reply, and claim button', async () => {
    const onSubmitReply = vi.fn().mockResolvedValue(undefined);
    const onClaimWorkspace = vi.fn();

    render(
      <MagicPacketViewerPage
        packet={SAMPLE_PACKET}
        onSubmitReply={onSubmitReply}
        onClaimWorkspace={onClaimWorkspace}
      />,
    );

    expect(screen.getByRole('heading', { name: '2026 Youth Literacy Sealed Packet' })).toBeTruthy();
    expect(
      screen.getByText(
        'Excluded: individual donor PII, survivor/client identities, staff home data',
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /\[2\] Q3 Attendance Ledger/i }));
    fireEvent.click(screen.getByRole('button', { name: /Quick question 1/i }));
    fireEvent.change(screen.getByLabelText('Your name and role'), {
      target: { value: 'Elena Torres, Program Officer' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send clarification/i }));

    await waitFor(() => {
      expect(onSubmitReply).toHaveBeenCalledWith({
        authorName: 'Elena Torres, Program Officer',
        body: 'Please share the latest board-approved budget breakdown for this program.',
        citationId: 'cit-2',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /Claim Foundation Workspace/i }));
    expect(onClaimWorkspace).toHaveBeenCalledWith('mind-light-test-nonprofit', 'thread-1');
  });

  it('renders distinct loading and revoked/error states', () => {
    const { rerender } = render(
      <MagicPacketViewerPage packet={null} isLoading onSubmitReply={vi.fn()} />,
    );
    expect(screen.getByText('Opening sealed packet')).toBeTruthy();

    const onRetry = vi.fn();
    rerender(
      <MagicPacketViewerPage
        packet={null}
        errorMessage="This sealed packet link was revoked."
        onRetry={onRetry}
        onSubmitReply={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('This sealed packet link was revoked.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
