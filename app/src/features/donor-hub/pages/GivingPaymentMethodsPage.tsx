import { CreditCard, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { brand, semantic, tint } from '@styles/tokens';
import type { DonorDonationRow } from '../types';

export interface GivingPaymentMethodsPageProps {
  donations?: DonorDonationRow[];
  livePhilEnabled?: boolean;
  loadError?: string | null;
}

type RailId = 'every.org' | 'zeffy' | 'chariot' | 'stripe';

interface RailGuidance {
  id: RailId;
  title: string;
  guidance: string;
  actionLabel: string;
  href: string;
  external: boolean;
}

const RAIL_DETAILS: Record<RailId, RailGuidance> = {
  'every.org': {
    id: 'every.org',
    title: 'Every.org (Card, ACH, Stock, Crypto)',
    guidance:
      'Every.org is a 501(c)(3) public charity processor and issues unified tax receipts directly. Manage monthly or annual schedules in your Every.org donor account.',
    actionLabel: 'Manage on Every.org',
    href: 'https://www.every.org/account',
    external: true,
  },
  zeffy: {
    id: 'zeffy',
    title: 'Zeffy (Zero-Fee Gifts & Event Tickets)',
    guidance:
      'Zeffy processes zero-fee gifts and event tickets directly for the recipient nonprofit, including quid-pro-quo fair-market-value splits.',
    actionLabel: 'Open Zeffy Donor Login',
    href: 'https://www.zeffy.com/en-US/login',
    external: true,
  },
  chariot: {
    id: 'chariot',
    title: 'Chariot DAFpay (Donor-Advised Fund Grants)',
    guidance:
      'DAF grants were already deducted when you funded your sponsoring DAF (such as Fidelity Charitable or Schwab Charitable). Manage recurring grant recommendations in your DAF sponsor portal.',
    actionLabel: 'Learn about DAFpay',
    href: 'https://dafpay.com',
    external: true,
  },
  stripe: {
    id: 'stripe',
    title: 'Mind Light / Stripe Direct',
    guidance:
      'Direct card and bank schedules hosted through Mind Light are managed in your Billing portal.',
    actionLabel: 'Manage in Billing',
    href: '/billing',
    external: false,
  },
};

function detectRail(row: DonorDonationRow): RailId | null {
  const rec = row as unknown as Record<string, unknown>;
  const tokens = [rec.integration_source, rec.source, rec.payment_method, rec.gift_type]
    .map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''))
    .join(' ');
  if (tokens.includes('chariot') || tokens.includes('dafpay') || tokens.includes('daf'))
    return 'chariot';
  if (tokens.includes('every')) return 'every.org';
  if (tokens.includes('zeffy')) return 'zeffy';
  if (tokens.includes('stripe') || tokens.includes('mindlight')) return 'stripe';
  return null;
}

/**
 * Payment methods page: the existing /billing surface owns Stripe portal and
 * setup sessions; when `livePhilEnabled` is active, rail-specific recurring and
 * receipt controls are surfaced alongside Billing.
 */
const GivingPaymentMethodsPage = ({
  donations = [],
  livePhilEnabled = false,
  loadError = null,
}: GivingPaymentMethodsPageProps) => {
  const completed = donations.filter((d) => d.status === 'completed');
  const activeRails = Array.from(
    new Set(completed.map(detectRail).filter((r): r is RailId => r !== null)),
  );

  return (
    <div>
      <h1 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 1.2rem' }}>
        Payment methods
      </h1>
      <div
        style={{
          padding: '1.2rem',
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
          alignItems: 'flex-start',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
          <CreditCard size={18} aria-hidden="true" style={{ color: brand.gold, flexShrink: 0 }} />
          <p
            style={{
              fontSize: '0.78rem',
              color: 'rgba(255, 255, 255, 0.8)',
              margin: 0,
              lineHeight: 1.6,
            }}
          >
            Saved cards and payment details are managed in Billing.
          </p>
        </div>
        <Link
          to="/billing"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: '44px',
            padding: '0.55rem 1.1rem',
            borderRadius: '10px',
            border: `1px solid ${tint(brand.gold, 0.4)}`,
            color: brand.gold,
            fontSize: '0.72rem',
            fontWeight: 800,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            textDecoration: 'none',
          }}
        >
          Open Billing
        </Link>
      </div>

      {livePhilEnabled && (
        <section
          aria-label="Giving rails and recurring schedules"
          style={{ marginTop: '1.4rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
        >
          <h2 style={{ fontSize: '0.92rem', fontWeight: 800, margin: 0 }}>
            Multi-rail recurring &amp; receipt controls
          </h2>

          {loadError ? (
            <div
              role="alert"
              data-testid="giving-rail-error"
              style={{
                padding: '0.9rem 1rem',
                borderRadius: '12px',
                background: tint(semantic.danger, 0.16),
                border: `1px solid ${tint(semantic.danger, 0.45)}`,
                color: brand.goldWash,
                fontSize: '0.76rem',
                lineHeight: 1.5,
              }}
            >
              {loadError}
            </div>
          ) : activeRails.length === 0 ? (
            <p
              data-testid="giving-rail-empty"
              style={{
                padding: '1rem 1.1rem',
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px dashed rgba(255, 255, 255, 0.16)',
                color: 'rgba(255, 255, 255, 0.72)',
                fontSize: '0.76rem',
                margin: 0,
                lineHeight: 1.6,
              }}
            >
              No active recurring gifts or external giving rails on record yet. Once you give via
              Every.org, Zeffy, Chariot DAFpay, or Mind Light, rail-specific management links appear
              here.
            </p>
          ) : (
            <div data-testid="giving-rail-controls" style={{ display: 'grid', gap: '0.8rem' }}>
              {activeRails.map((railId) => {
                const detail = RAIL_DETAILS[railId];
                return (
                  <div
                    key={detail.id}
                    style={{
                      padding: '1rem 1.15rem',
                      borderRadius: '14px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.65rem',
                      alignItems: 'flex-start',
                    }}
                  >
                    <div style={{ fontSize: '0.82rem', fontWeight: 800, color: brand.goldWash }}>
                      {detail.title}
                    </div>
                    <p
                      style={{
                        fontSize: '0.75rem',
                        color: 'rgba(255, 255, 255, 0.76)',
                        margin: 0,
                        lineHeight: 1.6,
                      }}
                    >
                      {detail.guidance}
                    </p>
                    {detail.external ? (
                      <a
                        href={detail.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          minHeight: '44px',
                          padding: '0.45rem 0.95rem',
                          borderRadius: '10px',
                          border: `1px solid ${tint(brand.gold, 0.4)}`,
                          color: brand.gold,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        {detail.actionLabel}
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    ) : (
                      <Link
                        to={detail.href}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          minHeight: '44px',
                          padding: '0.45rem 0.95rem',
                          borderRadius: '10px',
                          border: `1px solid ${tint(brand.gold, 0.4)}`,
                          color: brand.gold,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        {detail.actionLabel}
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default GivingPaymentMethodsPage;
