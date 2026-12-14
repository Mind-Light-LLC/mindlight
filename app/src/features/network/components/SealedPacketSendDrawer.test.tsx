import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SealedPacketSendDrawer } from './SealedPacketSendDrawer';
import type { PartnerRoomTarget, SealedPacketReceipt } from '@api/domains/network/magicPacketApi';

const PARTNER_ROOMS: PartnerRoomTarget[] = [
  {
    bilateralGrantId: 'bg-1',
    granteePrincipalId: 'principal-1',
    partnerName: 'Sierra Valley Foundation',
    relationshipKind: 'foundation_grantee_room',
    grantedScopes: ['assertions:read', 'financials:summary'],
    expiresAt: '2026-12-31T00:00:00Z',
  },
];

const RECEIPTS: SealedPacketReceipt[] = [
  {
    threadId: 'thread-1',
    accessGrantId: 'grant-1',
    bilateralGrantId: 'bg-1',
    recipientName: 'Sierra Valley Foundation',
    recipientEmail: 'grants@sierravalley.org',
    deliveryMode: 'live_time_bounded_room',
    stage: 'opened',
    sentAt: '2026-12-06T10:00:00Z',
    openedAt: '2026-12-06T15:00:00Z',
    repliedAt: null,
    revokedAt: null,
    expiresAt: '2026-12-20T10:00:00Z',
  },
];

describe('SealedPacketSendDrawer', () => {
  it('renders mandatory redaction lock strip, mode toggle, and sends on explicit confirmation', () => {
    const onSendPacket = vi.fn();
    const onRevokeAccess = vi.fn();
    const onClose = vi.fn();

    render(
      <SealedPacketSendDrawer
        open
        nonprofitId="mind-light-test-nonprofit"
        organizationName="Oak Street Community Services"
        packetTitle="2026 Youth Literacy Packet"
        partnerRooms={PARTNER_ROOMS}
        receipts={RECEIPTS}
        onSendPacket={onSendPacket}
        onRevokeAccess={onRevokeAccess}
        onClose={onClose}
      />,
    );

    expect(
      screen.getByText(
        'Excluded: individual donor PII, survivor/client identities, staff home data',
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Frozen PDF Snapshot/i }));
    fireEvent.click(screen.getByRole('button', { name: /Send sealed packet/i }));

    expect(onSendPacket).toHaveBeenCalledTimes(1);
    expect(onSendPacket).toHaveBeenCalledWith(
      expect.objectContaining({
        senderOrgId: 'mind-light-test-nonprofit',
        recipientKind: 'partner_room',
        partnerGrantId: 'bg-1',
        recipientName: 'Sierra Valley Foundation',
        deliveryMode: 'frozen_pdf_snapshot',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Revoke Access/i }));
    expect(onRevokeAccess).toHaveBeenCalledWith(RECEIPTS[0]);
  });

  it('validates external email recipient and renders empty receipt trail state', () => {
    const onSendPacket = vi.fn();

    render(
      <SealedPacketSendDrawer
        open
        nonprofitId="mind-light-test-nonprofit"
        organizationName="Oak Street Community Services"
        packetTitle="Annual Governance Packet"
        partnerRooms={[]}
        receipts={[]}
        onSendPacket={onSendPacket}
        onRevokeAccess={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const submitBtn = screen.getByRole('button', {
      name: /Send sealed packet/i,
    }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
    expect(screen.getByText(/No sealed packets sent yet/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Recipient organization'), {
      target: { value: 'Pacific Coast Fund' },
    });
    fireEvent.change(screen.getByLabelText('Recipient email'), {
      target: { value: 'officer@pacificcoast.org' },
    });

    expect(submitBtn.disabled).toBe(false);
    fireEvent.click(submitBtn);
    expect(onSendPacket).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientKind: 'external_email',
        recipientName: 'Pacific Coast Fund',
        recipientEmail: 'officer@pacificcoast.org',
        deliveryMode: 'live_time_bounded_room',
      }),
    );
  });
});
