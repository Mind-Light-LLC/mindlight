import React from 'react';
import { AlertTriangle, Clock, FileCheck2, HelpCircle } from 'lucide-react';

import {
  buildVendorObligations,
  type ObligationState,
  type VendorObligationInput,
} from '../../../../utils/vendorObligationModel';
import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
import type { InvoiceRecord } from '../types';

/** Loaded paid invoices inform paperwork review; they do not establish filing eligibility. */
export interface VendorObligationPanelProps {
  vendors: readonly VendorObligationInput[];
  /** UNFILTERED invoices. A UI filter must not change the paperwork review queue. */
  invoices: readonly InvoiceRecord[];
  /** The filing year's threshold. Omitted uses the model's documented default. */
  thresholdUsd?: number;
}

const STATE_STYLE: Record<
  Exclude<ObligationState, 'below_threshold' | 'ready_for_review'>,
  { icon: typeof AlertTriangle; tone: string; label: string }
> = {
  w9_missing: { icon: AlertTriangle, tone: 'var(--ml-color-danger, #9a2a2a)', label: 'No W-9' },
  w9_awaited: { icon: Clock, tone: 'var(--ml-color-warning, #a6621b)', label: 'W-9 requested' },
  unverifiable: {
    icon: HelpCircle,
    tone: 'var(--ml-color-text-muted, #55635d)',
    label: 'Unverified spend',
  },
};

const usd = (n: number) =>
  n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

const VendorObligationPanel = ({
  vendors,
  invoices,
  thresholdUsd,
}: VendorObligationPanelProps): React.ReactElement | null => {
  const invoicedSpendUsd = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of invoices ?? []) {
      if (!inv?.vendor_id) continue;
      // Only money that actually left. A pending bill is not a payment and does
      // not count toward a 1099.
      if (inv.status !== 'paid') continue;
      const amount = inv.amount;
      const next = (map.get(inv.vendor_id) ?? 0) + (amount ?? NaN);
      map.set(
        inv.vendor_id,
        typeof amount === 'number' &&
          Number.isSafeInteger(amount) &&
          amount > 0 &&
          Number.isSafeInteger(next)
          ? next
          : NaN,
      );
    }
    return new Map(Array.from(map, ([vendorId, cents]) => [vendorId, cents / 100]));
  }, [invoices]);

  const summary = React.useMemo(
    () => buildVendorObligations(vendors, { thresholdUsd, invoicedSpendUsd }),
    [vendors, thresholdUsd, invoicedSpendUsd],
  );

  const needsAttention = summary.obligations.filter(
    (o) => o.state === 'w9_missing' || o.state === 'w9_awaited' || o.state === 'unverifiable',
  );

  // Nothing to do and nothing unverified: the panel earns no space at all.
  if (needsAttention.length === 0 && summary.counts.ready_for_review === 0) return null;

  return (
    <section
      data-testid="vendor-obligation-panel"
      aria-label="Vendor tax paperwork review"
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '20px',
        padding: '1.25rem 1.5rem',
      }}
    >
      <header style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
        <h3
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, #16211c)',
          }}
        >
          Tax paperwork
        </h3>
        <span style={{ fontSize: '0.76rem', color: 'var(--ml-color-text-muted, #55635d)' }}>
          Review threshold: {usd(summary.thresholdUsd)}. Confirm the payment year, currency and
          filing eligibility with your CPA.
        </span>
      </header>

      {needsAttention.length > 0 ? (
        <ul style={{ listStyle: 'none', margin: '0.9rem 0 0', padding: 0 }}>
          {needsAttention.map((o) => {
            const style = STATE_STYLE[o.state as keyof typeof STATE_STYLE];
            const Icon = style.icon;
            return (
              <li
                key={o.key}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '18px minmax(0,1fr) auto',
                  gap: '0.7rem',
                  alignItems: 'start',
                  padding: '0.6rem 0',
                  borderTop: '1px solid rgba(0,0,0,0.05)',
                }}
              >
                <Icon size={16} style={{ color: style.tone, marginTop: 2 }} aria-hidden="true" />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      color: 'var(--ml-color-text-primary, #16211c)',
                    }}
                  >
                    {o.name}
                    <span
                      style={{
                        marginLeft: '0.5rem',
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        color: style.tone,
                        display: 'inline-block',
                      }}
                    >
                      {style.label}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      color: 'var(--ml-color-text-muted, #55635d)',
                      marginTop: 2,
                    }}
                  >
                    {o.note}
                  </div>
                </div>
                <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <div
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'var(--ml-color-text-primary, #16211c)',
                    }}
                  >
                    {o.spendUsd === null ? 'Unknown' : usd(o.spendUsd)}
                  </div>
                  <div
                    style={{ fontSize: '0.68rem', color: 'var(--ml-color-text-muted, #55635d)' }}
                  >
                    {o.spendVerified ? 'invoiced' : 'unverified'}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <footer
        style={{
          marginTop: '0.85rem',
          paddingTop: '0.6rem',
          borderTop: '1px solid rgba(0,0,0,0.05)',
          fontSize: '0.74rem',
          color: 'var(--ml-color-text-muted, #55635d)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
        }}
      >
        <FileCheck2 size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
        {summary.counts.ready_for_review} with W-9 for review · {summary.counts.below_threshold}{' '}
        under the review threshold on loaded paid invoices
        {summary.anyUnverified ? ' · some spend totals are unverified' : ''}.
      </footer>
    </section>
  );
};

export default VendorObligationPanel;
