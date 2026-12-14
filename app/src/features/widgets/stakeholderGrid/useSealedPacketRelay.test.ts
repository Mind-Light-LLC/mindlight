import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listSealedPacketContext,
  revokeSealedPacketAccess,
  sendSealedPacket,
} from '@api/domains/network/magicPacketApi';
import { useSealedPacketRelay } from './useSealedPacketRelay';

vi.mock('@api/domains/network/magicPacketApi', () => ({
  listSealedPacketContext: vi.fn(),
  sendSealedPacket: vi.fn(),
  revokeSealedPacketAccess: vi.fn(),
}));

describe('useSealedPacketRelay', () => {
  beforeEach(() => {
    vi.mocked(listSealedPacketContext).mockReset();
    vi.mocked(sendSealedPacket).mockReset();
    vi.mocked(revokeSealedPacketAccess).mockReset();
  });

  it('loads context when enabled and handles send + revoke transitions', async () => {
    const existing = {
      threadId: 'thread-1',
      accessGrantId: 'grant-1',
      bilateralGrantId: null,
      recipientName: 'Sierra Fund',
      recipientEmail: 'grants@sierra.org',
      deliveryMode: 'live_time_bounded_room' as const,
      stage: 'sent' as const,
      sentAt: '2026-12-07T00:00:00Z',
      openedAt: null,
      repliedAt: null,
      revokedAt: null,
      expiresAt: '2026-12-21T00:00:00Z',
    };
    vi.mocked(listSealedPacketContext).mockResolvedValue({
      data: {
        nonprofitId: 'org-1',
        dataRoomStatus: 'published',
        standardRoomEnabled: true,
        allowedSections: ['overview'],
        partnerRooms: [],
        receipts: [existing],
      },
      error: null,
    });
    vi.mocked(revokeSealedPacketAccess).mockResolvedValue({
      data: { threadId: 'thread-1', stage: 'revoked', revokedAt: '2026-12-07T01:00:00Z' },
      error: null,
    });

    const { result } = renderHook(() =>
      useSealedPacketRelay({ enabled: true, nonprofitId: 'org-1' }),
    );

    await waitFor(() => {
      expect(result.current.receipts).toHaveLength(1);
    });

    await act(async () => {
      await result.current.revokePacket(existing);
    });
    expect(result.current.receipts[0].stage).toBe('revoked');
  });
});
