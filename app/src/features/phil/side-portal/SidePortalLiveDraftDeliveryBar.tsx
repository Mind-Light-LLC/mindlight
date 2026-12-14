/**
 * Connected Google Workspace email bar and governed Mind Light send controls
 * for the Side Portal live draft stage. No em dashes.
 */
import React from 'react';
import { Check, ExternalLink, Mail, Send } from 'lucide-react';
import { sidePortalStyles } from './sidePortalStyles';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';
import { useSidePortalDeliveryActions } from './useSidePortalDeliveryActions';

export interface SidePortalLiveDraftDeliveryBarProps {
  nonprofitId: string;
  draft: SidePortalLiveDraftPayload;
  effectiveKind: 'stewardship_note' | 'segment_mailer';
  to: string;
  subject: string;
  body: string;
  isStreaming: boolean;
  user?: { id?: string; email?: string | null; name?: string | null } | null;
}

export function SidePortalLiveDraftDeliveryBar({
  nonprofitId,
  draft,
  effectiveKind,
  to,
  subject,
  body,
  isStreaming,
  user,
}: SidePortalLiveDraftDeliveryBarProps) {
  const {
    isAdminOrFounder,
    approverLabel,
    googleConnected,
    googleEmail,
    checkingGoogle,
    busySend,
    busyThanked,
    giftThanked,
    receiptMsg,
    errorMsg,
    mailtoHref,
    handleOpenGmail,
    handleConnectGoogle,
    handleMarkGiftThanked,
    handleGovernedSend,
  } = useSidePortalDeliveryActions({ nonprofitId, draft, effectiveKind, to, subject, body, user });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div
        data-testid="side-portal-connected-email-bar"
        style={{
          ...sidePortalStyles.sectionCard,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
            fontSize: '11.5px',
          }}
        >
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
          >
            <Mail size={13} aria-hidden="true" />
            <span>
              {googleConnected && googleEmail
                ? `Connected email: ${googleEmail}`
                : checkingGoogle
                  ? 'Checking connected email...'
                  : 'Connected email: Not linked'}
            </span>
          </span>

          {!googleConnected && !checkingGoogle ? (
            <button
              type="button"
              data-testid="side-portal-connect-google"
              onClick={() => void handleConnectGoogle()}
              style={secondaryPillBtnStyle}
            >
              Connect Google Email
            </button>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {googleConnected && googleEmail ? (
            <button
              type="button"
              data-testid="side-portal-send-gmail"
              onClick={handleOpenGmail}
              style={secondaryPillBtnStyle}
            >
              <ExternalLink size={12} aria-hidden="true" />
              <span>Send via Gmail ({googleEmail})</span>
            </button>
          ) : null}

          <a
            href={mailtoHref}
            data-testid="side-portal-open-mailto"
            style={{ ...secondaryPillBtnStyle, textDecoration: 'none' }}
          >
            <span>Open in Mail App</span>
          </a>

          {draft.donationId ? (
            <button
              type="button"
              data-testid="side-portal-mark-thanked"
              disabled={busyThanked || giftThanked}
              onClick={() => void handleMarkGiftThanked()}
              style={{ ...secondaryPillBtnStyle, opacity: busyThanked || giftThanked ? 0.75 : 1 }}
            >
              <Check size={12} aria-hidden="true" />
              <span>{giftThanked ? 'Gift Thanked' : 'Mark gift thanked'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {effectiveKind === 'stewardship_note' ? (
        <button
          type="button"
          data-testid={isAdminOrFounder ? 'side-portal-approve-send' : 'side-portal-queue-send'}
          disabled={busySend || isStreaming}
          onClick={() => void handleGovernedSend()}
          style={{ ...primaryBtnFlexStyle, opacity: busySend || isStreaming ? 0.7 : 1 }}
        >
          <Send size={13} aria-hidden="true" />
          <span>
            {busySend
              ? isAdminOrFounder
                ? 'Approving & sending...'
                : 'Queueing for approval...'
              : isAdminOrFounder
                ? 'Approve & Send Email'
                : 'Queue for Approval'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          data-testid="side-portal-queue-mailer"
          disabled={busySend || isStreaming}
          onClick={() => void handleGovernedSend()}
          style={{ ...primaryBtnFlexStyle, opacity: busySend || isStreaming ? 0.7 : 1 }}
        >
          <Send size={13} aria-hidden="true" />
          <span>{busySend ? 'Queueing mailer...' : 'Queue Segment Mailer'}</span>
        </button>
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '11px',
          color: 'var(--ml-color-text-muted)',
        }}
      >
        <span>Outward relay: mindlight.studio (governed)</span>
        <span>Approver: {approverLabel}</span>
      </div>

      {receiptMsg ? (
        <div
          role="status"
          data-testid="side-portal-live-draft-receipt"
          style={{ ...sidePortalStyles.wellBox, fontSize: '12px', fontWeight: 600 }}
        >
          {receiptMsg}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          data-testid="side-portal-live-draft-error"
          style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ml-color-danger-ink)' }}
        >
          {errorMsg}
        </div>
      ) : null}
    </div>
  );
}

const primaryBtnFlexStyle: React.CSSProperties = {
  ...sidePortalStyles.primaryActionBtn,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
};

const secondaryPillBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  minHeight: '32px',
  padding: '5px 10px',
  borderRadius: '9px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '11.5px',
  fontWeight: 700,
  cursor: 'pointer',
};
