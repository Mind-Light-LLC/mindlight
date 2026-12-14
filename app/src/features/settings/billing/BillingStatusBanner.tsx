import React from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { SETTINGS_THEME as T } from '../shell';

export type BillingStatusBannerProps = {
  subscriptionStatus?: string | null;
  isAdmin: boolean;
  isRedirecting: boolean;
  onManage: () => void;
};

/**
 * Accessible Morning-light payment alert banner for dunning states.
 *
 * - `past_due`: paid features remain active during Stripe smart retries so a
 *   brief card hiccup does not interrupt grant work.
 * - `unpaid`: all retries exhausted; effective tier has paused to Standard ($0)
 *   while all organizational records remain intact.
 */
export const BillingStatusBanner: React.FC<BillingStatusBannerProps> = ({
  subscriptionStatus,
  isAdmin,
  isRedirecting,
  onManage,
}) => {
  const normalized = (subscriptionStatus ?? '').trim().toLowerCase();
  if (normalized !== 'past_due' && normalized !== 'unpaid') {
    return null;
  }

  const isUnpaid = normalized === 'unpaid';
  const accentColor = isUnpaid ? T.danger : T.warning;
  const bgTint = isUnpaid ? 'rgba(192, 57, 43, 0.06)' : 'rgba(183, 121, 31, 0.08)';
  const borderTint = isUnpaid ? 'rgba(192, 57, 43, 0.28)' : 'rgba(183, 121, 31, 0.32)';

  const heading = isUnpaid
    ? 'Subscription paused after failed payment retries'
    : 'Recent subscription payment failed';
  const body = isUnpaid
    ? 'Your workspace is running on Standard ($0) with all records intact. Update your payment method in Stripe to restore paid capacity and workflows.'
    : 'Stripe is retrying your card automatically and your paid plan remains active during this grace window. Update your payment method to avoid an interruption.';

  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.85rem',
        padding: '0.95rem 1.15rem',
        borderRadius: T.radiusGroup,
        border: `1px solid ${borderTint}`,
        background: bgTint,
        fontFamily: T.font,
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'flex-start', gap: '0.7rem', flex: 1, minWidth: 220 }}
      >
        <AlertTriangle
          size={18}
          color={accentColor}
          style={{ marginTop: 2, flexShrink: 0 }}
          aria-hidden
        />
        <div>
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: T.ink }}>{heading}</div>
          <div style={{ fontSize: '0.78rem', color: T.muted, marginTop: 3, lineHeight: 1.45 }}>
            {body}
          </div>
        </div>
      </div>

      {isAdmin ? (
        <button
          type="button"
          onClick={onManage}
          disabled={isRedirecting}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
            minHeight: 44,
            padding: '0.5rem 1rem',
            borderRadius: T.radiusPill,
            border: `1px solid ${T.borderStrong}`,
            background: T.card,
            color: T.ink,
            fontFamily: T.font,
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: isRedirecting ? 'default' : 'pointer',
            opacity: isRedirecting ? 0.7 : 1,
            flexShrink: 0,
          }}
        >
          <ExternalLink size={13} aria-hidden /> Update payment method
        </button>
      ) : (
        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: T.muted }}>
          Ask a workspace admin to update billing
        </span>
      )}
    </div>
  );
};
