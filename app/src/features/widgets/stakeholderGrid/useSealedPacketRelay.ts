import { useEffect, useState } from 'react';
import {
  listSealedPacketContext,
  revokeSealedPacketAccess,
  sendSealedPacket,
  type PartnerRoomTarget,
  type SealedPacketReceipt,
  type SendSealedPacketInput,
} from '@api/domains/network/magicPacketApi';

export interface UseSealedPacketRelayParams {
  readonly enabled: boolean;
  readonly nonprofitId: string;
  readonly onPacketSent?: (receipt: SealedPacketReceipt, note: string) => void;
}

export interface UseSealedPacketRelayResult {
  readonly drawerOpen: boolean;
  readonly openDrawer: () => void;
  readonly closeDrawer: () => void;
  readonly partnerRooms: readonly PartnerRoomTarget[];
  readonly receipts: readonly SealedPacketReceipt[];
  readonly isSending: boolean;
  readonly revokingThreadId: string | null;
  readonly errorMessage: string | null;
  readonly sendPacket: (input: SendSealedPacketInput) => Promise<void>;
  readonly revokePacket: (receipt: SealedPacketReceipt) => Promise<void>;
}

export function useSealedPacketRelay({
  enabled,
  nonprofitId,
  onPacketSent,
}: UseSealedPacketRelayParams): UseSealedPacketRelayResult {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [partnerRooms, setPartnerRooms] = useState<readonly PartnerRoomTarget[]>([]);
  const [receipts, setReceipts] = useState<readonly SealedPacketReceipt[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [revokingThreadId, setRevokingThreadId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !nonprofitId.trim()) return undefined;
    let cancelled = false;
    void listSealedPacketContext(nonprofitId)
      .then((res) => {
        if (cancelled || res.error || !res.data) return;
        setPartnerRooms(res.data.partnerRooms);
        setReceipts(res.data.receipts);
      })
      .catch(() => {
        // Offline or unauthenticated preview falls back to empty local trail.
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, nonprofitId]);

  const sendPacket = async (input: SendSealedPacketInput): Promise<void> => {
    setIsSending(true);
    setErrorMessage(null);
    try {
      const res = await sendSealedPacket(input);
      if (res.error || !res.data) {
        setErrorMessage(res.error?.message ?? 'Could not send sealed packet.');
        return;
      }
      const nextReceipt = res.data.receipt;
      setReceipts((prev) => [nextReceipt, ...prev]);
      onPacketSent?.(nextReceipt, input.messageBody);
    } finally {
      setIsSending(false);
    }
  };

  const revokePacket = async (receipt: SealedPacketReceipt): Promise<void> => {
    setRevokingThreadId(receipt.threadId);
    setErrorMessage(null);
    try {
      const res = await revokeSealedPacketAccess({
        nonprofitId,
        threadId: receipt.threadId,
        accessGrantId: receipt.accessGrantId,
        bilateralGrantId: receipt.bilateralGrantId,
      });
      if (res.error || !res.data) {
        setErrorMessage(res.error?.message ?? 'Could not revoke packet access.');
        return;
      }
      const revokedAt = res.data.revokedAt;
      setReceipts((prev) =>
        prev.map((item) =>
          item.threadId === receipt.threadId ? { ...item, stage: 'revoked', revokedAt } : item,
        ),
      );
    } finally {
      setRevokingThreadId(null);
    }
  };

  return {
    drawerOpen,
    openDrawer: () => {
      setErrorMessage(null);
      setDrawerOpen(true);
    },
    closeDrawer: () => setDrawerOpen(false),
    partnerRooms,
    receipts,
    isSending,
    revokingThreadId,
    errorMessage,
    sendPacket,
    revokePacket,
  };
}
