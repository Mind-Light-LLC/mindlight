import React, { useId, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FileLock2,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { WorkspaceDrawerShell } from '@components/ui/stencils';
import {
  REDACTION_LOCK_EXCLUSIONS,
  type PacketDeliveryMode,
  type PacketRecipientKind,
  type PartnerRoomTarget,
  type SealedPacketReceipt,
  type SendSealedPacketInput,
} from '@api/domains/network/magicPacketApi';
import { SealedPacketReceiptList } from './SealedPacketReceiptList';
import styles from './magicPacket.module.css';

export interface SealedPacketSendDrawerProps {
  open: boolean;
  nonprofitId: string;
  organizationName: string;
  packetTitle: string;
  partnerRooms: readonly PartnerRoomTarget[];
  receipts: readonly SealedPacketReceipt[];
  isSending?: boolean;
  revokingThreadId?: string | null;
  errorMessage?: string | null;
  onSendPacket: (input: SendSealedPacketInput) => Promise<void> | void;
  onRevokeAccess: (receipt: SealedPacketReceipt) => Promise<void> | void;
  onClose: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EXPIRY_OPTIONS = [7, 14, 30] as const;

export const SealedPacketSendDrawer: React.FC<SealedPacketSendDrawerProps> = ({
  open,
  nonprofitId,
  organizationName,
  packetTitle,
  partnerRooms,
  receipts,
  isSending = false,
  revokingThreadId = null,
  errorMessage = null,
  onSendPacket,
  onRevokeAccess,
  onClose,
}) => {
  const recipientNameId = useId();
  const recipientEmailId = useId();
  const subjectId = useId();
  const noteId = useId();

  const [recipientKind, setRecipientKind] = useState<PacketRecipientKind>(
    partnerRooms.length > 0 ? 'partner_room' : 'external_email',
  );
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(
    partnerRooms[0]?.bilateralGrantId ?? '',
  );
  const [externalName, setExternalName] = useState('');
  const [externalEmail, setExternalEmail] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<PacketDeliveryMode>('live_time_bounded_room');
  const [expiresInDays, setExpiresInDays] = useState<number>(14);
  const [subject, setSubject] = useState(`${packetTitle} from ${organizationName}`);
  const [messageBody, setMessageBody] = useState(
    `Sharing our verified sealed packet for ${organizationName}. You can review citations and send clarification questions without creating an account.`,
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedPartner =
    partnerRooms.find((room) => room.bilateralGrantId === selectedPartnerId) ?? null;

  const isExternalValid =
    externalName.trim().length > 0 && EMAIL_PATTERN.test(externalEmail.trim());
  const isRecipientValid =
    recipientKind === 'partner_room' ? Boolean(selectedPartner) : isExternalValid;
  const canSend =
    !isSending && isRecipientValid && subject.trim().length > 0 && messageBody.trim().length > 0;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!isRecipientValid) {
      setLocalError(
        recipientKind === 'partner_room'
          ? 'Select a connected partner room before sending.'
          : 'Enter a recipient organization name and valid email address.',
      );
      return;
    }
    if (!subject.trim() || !messageBody.trim()) {
      setLocalError('Subject and cover note are required before sending.');
      return;
    }
    setLocalError(null);
    await onSendPacket({
      senderOrgId: nonprofitId,
      recipientKind,
      partnerGrantId: recipientKind === 'partner_room' ? selectedPartner?.bilateralGrantId : null,
      granteePrincipalId:
        recipientKind === 'partner_room' ? selectedPartner?.granteePrincipalId : null,
      recipientName:
        recipientKind === 'partner_room'
          ? (selectedPartner?.partnerName ?? '')
          : externalName.trim(),
      recipientEmail: recipientKind === 'external_email' ? externalEmail.trim() : null,
      deliveryMode,
      subject: subject.trim(),
      messageBody: messageBody.trim(),
      expiresInDays,
    });
  };

  const displayedError = errorMessage ?? localError;

  return (
    <WorkspaceDrawerShell
      open={open}
      onClose={onClose}
      eyebrow="Sealed packet handoff"
      title={`Send ${packetTitle}`}
      subtitle="Human confirmation is required. Recipients can inspect citations and reply without signing up."
      width="560px"
      data-testid="sealed-packet-send-drawer"
      footer={
        <div className={styles.footerRow}>
          <span className={styles.segmentHint}>
            Nothing is delivered until you click Send sealed packet.
          </span>
          <div className={styles.actionsRow}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              form="sealed-packet-handoff-form"
              className={styles.primaryBtn}
              disabled={!canSend}
            >
              <Send size={14} aria-hidden="true" />
              <span>{isSending ? 'Sending...' : 'Send sealed packet'}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className={styles.drawerBody}>
        <div className={styles.redactionStrip} role="note" aria-label="Redaction lock guarantee">
          <ShieldCheck size={18} className={styles.redactionIcon} aria-hidden="true" />
          <div>
            <span className={styles.redactionTitle}>Redaction lock active</span>
            <span>{REDACTION_LOCK_EXCLUSIONS}</span>
          </div>
        </div>

        {displayedError ? (
          <div className={styles.alertBox} role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        ) : null}

        <form id="sealed-packet-handoff-form" onSubmit={handleSubmit} className={styles.drawerBody}>
          <section className={styles.section} aria-label="Recipient destination">
            <h3 className={styles.sectionLabel}>Recipient</h3>
            <div className={styles.segmentedRow} role="group" aria-label="Recipient type">
              <button
                type="button"
                className={
                  recipientKind === 'partner_room' ? styles.segmentBtnActive : styles.segmentBtn
                }
                aria-pressed={recipientKind === 'partner_room'}
                onClick={() => {
                  setRecipientKind('partner_room');
                  setLocalError(null);
                }}
              >
                <span className={styles.segmentTitle}>
                  <Building2 size={14} aria-hidden="true" />
                  Named partner room
                </span>
                <span className={styles.segmentHint}>Send into an active bilateral room.</span>
              </button>

              <button
                type="button"
                className={
                  recipientKind === 'external_email' ? styles.segmentBtnActive : styles.segmentBtn
                }
                aria-pressed={recipientKind === 'external_email'}
                onClick={() => {
                  setRecipientKind('external_email');
                  setLocalError(null);
                }}
              >
                <span className={styles.segmentTitle}>
                  <Mail size={14} aria-hidden="true" />
                  External email
                </span>
                <span className={styles.segmentHint}>Zero-signup magic link relay.</span>
              </button>
            </div>

            {recipientKind === 'partner_room' ? (
              partnerRooms.length === 0 ? (
                <div className={styles.emptyBox} role="status">
                  No active partner rooms yet. Switch to External email to send a zero-signup magic
                  link.
                </div>
              ) : (
                <ul className={styles.partnerList} aria-label="Connected partner rooms">
                  {partnerRooms.map((room) => {
                    const isSelected = room.bilateralGrantId === selectedPartnerId;
                    return (
                      <li key={room.bilateralGrantId}>
                        <button
                          type="button"
                          className={isSelected ? styles.partnerOptionActive : styles.partnerOption}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedPartnerId(room.bilateralGrantId)}
                        >
                          <span>
                            <strong>{room.partnerName}</strong>
                            <span className={styles.segmentHint}>
                              {' '}
                              ({room.grantedScopes.length} scopes)
                            </span>
                          </span>
                          {isSelected ? <CheckCircle2 size={15} aria-hidden="true" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              <div className={styles.fieldGrid}>
                <div className={styles.field}>
                  <label htmlFor={recipientNameId} className={styles.fieldLabel}>
                    Recipient organization
                  </label>
                  <input
                    id={recipientNameId}
                    type="text"
                    className={styles.input}
                    value={externalName}
                    onChange={(event) => {
                      setExternalName(event.target.value);
                      setLocalError(null);
                    }}
                    placeholder="Sierra Valley Foundation"
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor={recipientEmailId} className={styles.fieldLabel}>
                    Recipient email
                  </label>
                  <input
                    id={recipientEmailId}
                    type="email"
                    className={styles.input}
                    value={externalEmail}
                    onChange={(event) => {
                      setExternalEmail(event.target.value);
                      setLocalError(null);
                    }}
                    placeholder="grants@foundation.org"
                    required
                  />
                </div>
              </div>
            )}
          </section>

          <section className={styles.section} aria-label="Delivery format">
            <h3 className={styles.sectionLabel}>Delivery format</h3>
            <div className={styles.segmentedRow} role="group" aria-label="Packet delivery mode">
              <button
                type="button"
                className={
                  deliveryMode === 'frozen_pdf_snapshot'
                    ? styles.segmentBtnActive
                    : styles.segmentBtn
                }
                aria-pressed={deliveryMode === 'frozen_pdf_snapshot'}
                onClick={() => setDeliveryMode('frozen_pdf_snapshot')}
              >
                <span className={styles.segmentTitle}>
                  <FileLock2 size={14} aria-hidden="true" />
                  Frozen PDF Snapshot
                </span>
                <span className={styles.segmentHint}>Static point-in-time record.</span>
              </button>

              <button
                type="button"
                className={
                  deliveryMode === 'live_time_bounded_room'
                    ? styles.segmentBtnActive
                    : styles.segmentBtn
                }
                aria-pressed={deliveryMode === 'live_time_bounded_room'}
                onClick={() => setDeliveryMode('live_time_bounded_room')}
              >
                <span className={styles.segmentTitle}>
                  <Clock size={14} aria-hidden="true" />
                  Live Time-Bounded Room
                </span>
                <span className={styles.segmentHint}>Live citations with instant revoke.</span>
              </button>
            </div>

            {deliveryMode === 'live_time_bounded_room' ? (
              <div className={styles.expiryRow} role="group" aria-label="Access expiry window">
                <span className={styles.fieldLabel}>Expires in:</span>
                {EXPIRY_OPTIONS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    className={expiresInDays === days ? styles.pillBtnActive : styles.pillBtn}
                    aria-pressed={expiresInDays === days}
                    onClick={() => setExpiresInDays(days)}
                  >
                    {days} days
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <section className={styles.fieldGrid} aria-label="Packet cover note">
            <div className={styles.field}>
              <label htmlFor={subjectId} className={styles.fieldLabel}>
                Subject
              </label>
              <input
                id={subjectId}
                type="text"
                className={styles.input}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label htmlFor={noteId} className={styles.fieldLabel}>
                Cover note
              </label>
              <textarea
                id={noteId}
                rows={3}
                className={styles.textarea}
                value={messageBody}
                onChange={(event) => setMessageBody(event.target.value)}
                required
              />
            </div>
          </section>
        </form>

        <SealedPacketReceiptList
          receipts={receipts}
          revokingThreadId={revokingThreadId}
          onRevokeAccess={onRevokeAccess}
        />
      </div>
    </WorkspaceDrawerShell>
  );
};
