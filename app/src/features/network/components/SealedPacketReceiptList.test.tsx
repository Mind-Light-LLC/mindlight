import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SealedPacketReceipt } from '@api/domains/network/magicPacketApi';
import { SealedPacketReceiptList } from './SealedPacketReceiptList';

const OPENED_RECEIPT: SealedPacketReceipt = {
  threadId: 'thread-1',
  accessGrantId: 'grant-1',
  bilateralGrantId: 'bg-1',
  recipientName: 'Sierra Valley Foundation',
  recipientEmail: null,
  deliveryMode: 'live_time_bounded_room',
  stage: 'opened',
  sentAt: '2026-12-06T10:00:00Z',
  openedAt: '2026-12-06T12:00:00Z',
  repliedAt: null,
  revokedAt: null,
  expiresAt: '2026-12-20T10:00:00Z',
};

describe('SealedPacketReceiptList', () => {
  it('renders empty state when no receipts exist', () => {
    render(<SealedPacketReceiptList receipts={[]} onRevokeAccess={vi.fn()} />);
    expect(screen.getByText(/No sealed packets sent yet/i)).toBeInTheDocument();
  });

  it('renders Sent -> Opened -> Replied trail and revokes active access', () => {
    const onRevoke = vi.fn();
    render(
      <SealedPacketReceiptList
        receipts={[
          OPENED_RECEIPT,
          { ...OPENED_RECEIPT, threadId: 'thread-2', stage: 'revoked', recipientName: 'Bay Fund' },
        ]}
        onRevokeAccess={onRevoke}
      />,
    );

    expect(screen.getByText('Sierra Valley Foundation')).toBeInTheDocument();
    expect(screen.getByText('Access revoked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Revoke Access/i }));
    expect(onRevoke).toHaveBeenCalledWith(OPENED_RECEIPT);
  });
});
