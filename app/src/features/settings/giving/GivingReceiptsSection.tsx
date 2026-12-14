import React, { useMemo } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { SettingsSection } from '../shell/SettingsSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import type { GivingOrgInfo } from './givingModel';
import {
  TAX_RECEIPT_ISSUANCE_NOTE,
  describeConfirmationState,
  readReceiptPosture,
} from './receiptPosture';

export type GivingReceiptsSectionProps = {
  info: GivingOrgInfo;
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: '1rem',
  padding: '0.7rem 0',
  fontSize: '0.85rem',
};

const captionStyle: React.CSSProperties = {
  margin: '0.6rem 0 0',
  fontSize: '0.78rem',
  lineHeight: 1.55,
  color: T.muted,
};

function Row({
  label,
  value,
  tone = 'ink',
  divider = true,
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'ink' | 'muted' | 'gold';
  divider?: boolean;
}) {
  const color = tone === 'gold' ? T.gold : tone === 'muted' ? T.muted : T.ink;
  return (
    <div style={divider ? { borderBottom: `1px solid ${T.borderSubtle}`, ...rowStyle } : rowStyle}>
      <span style={{ color: T.muted, flexShrink: 0 }}>{label}</span>
      <span style={{ color, fontWeight: 600, textAlign: 'right', minWidth: 0 }}>{value}</span>
    </div>
  );
}

/**
 * Receipt posture for donations, derived from the org record rather than
 * announced. Every claim on this panel is either a field the org supplied or a
 * constant of the sending path (`receiptPosture.ts` carries the reasoning).
 *
 * The one thing deliberately NOT here is a tax-deductibility statement on
 * outbound mail. The nonprofit is the recipient of record, so that sentence is
 * theirs to make, and `_shared/emails/DonationConfirmationEmail.tsx` keeps it
 * out of the confirmation email on purpose. This panel says so plainly instead
 * of promising it is on the way.
 */
export function GivingReceiptsSection({ info }: GivingReceiptsSectionProps) {
  const posture = useMemo(() => readReceiptPosture(info), [info]);
  const { acknowledgmentReady, missing, requirements } = posture;

  return (
    <SettingsSection
      title="Receipts and tax"
      description="What donors see on their receipt, and how it is sent."
    >
      <div style={{ padding: '0.4rem 1.25rem 1.1rem', fontFamily: T.font }}>
        <Row
          label="Donation confirmations"
          value={posture.confirmationState === 'sending' ? 'Sending' : 'Not sending'}
          tone={posture.confirmationState === 'sending' ? 'ink' : 'gold'}
        />
        <Row label="Sent as" value={posture.senderName} />
        <Row label="From address" value={posture.senderAddress} tone="muted" />
        <Row label="Replies go to" value={posture.replyTo} tone="muted" divider={false} />

        <p style={captionStyle}>
          {describeConfirmationState(posture.confirmationState)} Donors see your organization&apos;s
          name on the message; the address stays on our verified domain so the mail authenticates
          and reaches inboxes. Replies route to our support address for now, not to your own.
        </p>

        <div
          style={{
            marginTop: '1.1rem',
            paddingTop: '1rem',
            borderTop: `1px solid ${T.borderSubtle}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
            {acknowledgmentReady ? (
              <CheckCircle2
                size={18}
                aria-hidden
                style={{ color: T.success, flexShrink: 0, marginTop: 2 }}
              />
            ) : (
              <AlertTriangle
                size={18}
                aria-hidden
                style={{ color: T.gold, flexShrink: 0, marginTop: 2 }}
              />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.92rem', fontWeight: 600, color: T.ink }}>
                {acknowledgmentReady
                  ? 'Your receipt details are on file'
                  : `${missing.length} receipt detail${missing.length === 1 ? '' : 's'} missing`}
              </div>
              <p
                style={{
                  margin: '0.25rem 0 0',
                  fontSize: '0.82rem',
                  lineHeight: 1.55,
                  color: T.muted,
                }}
              >
                {acknowledgmentReady
                  ? 'An acknowledgment you write can carry your name, EIN and address.'
                  : 'Add these in Organization. Until they are on file, a receipt cannot carry them.'}
              </p>
            </div>
          </div>

          <div style={{ marginTop: '0.85rem' }}>
            {requirements.map((requirement, index) => (
              <Row
                key={requirement.key}
                label={requirement.label}
                value={requirement.value ?? 'Not on file'}
                tone={requirement.value ? 'ink' : 'gold'}
                divider={index < requirements.length - 1}
              />
            ))}
          </div>

          {missing.length > 0 && (
            <ul
              style={{
                margin: '0.7rem 0 0',
                paddingLeft: '1.1rem',
                fontSize: '0.78rem',
                lineHeight: 1.55,
                color: T.muted,
              }}
            >
              {missing.map((requirement) => (
                <li key={requirement.key}>{requirement.missingConsequence}</li>
              ))}
            </ul>
          )}
        </div>

        <p style={captionStyle}>
          The confirmation email we send is not a tax receipt and does not state that a gift is
          deductible. {TAX_RECEIPT_ISSUANCE_NOTE}{' '}
          {posture.isConfirmed501c3
            ? 'Your record shows 501(c)(3) status.'
            : 'We have no confirmed 501(c)(3) classification on your record, which is a separate check from the fields above.'}
        </p>
      </div>
    </SettingsSection>
  );
}
