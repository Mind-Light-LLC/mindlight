import React from 'react';
import { Cloud, CreditCard, FileSpreadsheet, Leaf, PenTool, Repeat, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../theme/financialGlassTheme';
/**
 * Single donation feed row (mechanical extraction from DonationsSection),
 * plus the program chip and honest status labels: non-completed rows show
 * their real status (pending, refunded, failed, disputed) and are never
 * dressed up as received money.
 */

export const fmt = (n: number | string | null | undefined): string =>
  `$${(Number(n) || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

interface SourceMeta {
  label: string;
  color: string;
  icon: LucideIcon;
}

const SOURCE_META: Record<string, SourceMeta> = {
  salesforce: { label: 'Salesforce CRM', color: '#22c55e', icon: Cloud },
  stripe: { label: 'Stripe Payments', color: '#22c55e', icon: CreditCard },
  little_green_light: { label: 'Little Green Light', color: '#22c55e', icon: Leaf },
  csv_import: { label: 'CSV Import', color: '#22c55e', icon: FileSpreadsheet },
  manual: { label: 'Manual Entry', color: '#f59e0b', icon: PenTool },
  mindlight: { label: 'Mind Light Portal', color: '#22c55e', icon: Users },
};

export const getSourceMeta = (source: string | null | undefined): SourceMeta => {
  if (!source) return SOURCE_META.mindlight;
  const s = source.toLowerCase();
  if (s.includes('salesforce') || s === 'sf') return SOURCE_META.salesforce;
  if (s.includes('stripe')) return SOURCE_META.stripe;
  if (s.includes('green_light') || s.includes('lgl')) return SOURCE_META.little_green_light;
  if (s.includes('csv') || s.includes('import')) return SOURCE_META.csv_import;
  if (s.includes('manual')) return SOURCE_META.manual;
  return SOURCE_META.mindlight;
};

export interface DonationRowDonation {
  id?: string | null;
  amount?: number | string | null;
  created_at?: string | null;
  received_date?: string | null;
  currency?: string | null;
  payment_method?: string | null;
  deductible_amount?: number | null;
  status?: string | null;
  donor_name?: string | null;
  donor_email?: string | null;
  is_recurring?: boolean | null;
  recurring_interval?: string | null;
  source?: string | null;
  salesforce_opportunity_id?: string | null;
  stripe_payment_intent_id?: string | null;
  program_id?: string | null;
}

export interface ReceiptsDonorsNonprofit extends Record<string, unknown> {
  id?: string;
  name?: string;
  ein?: string | null;
  address?: string | null;
  mailing_address?: string | null;
}

/** Maps a donations row to the receipt shape generateDonationReceiptPDF reads. */
export const toReceipt = (donation: DonationRowDonation, nonprofit: ReceiptsDonorsNonprofit) => {
  const donationDate = donation.received_date || donation.created_at || null;
  const amount = Number(donation.amount) || 0;
  return {
    id: donation.id ?? null,
    receipt_number: donation.id
      ? `ML-${donation.id.replace(/-/g, '').slice(0, 10).toUpperCase()}`
      : 'ML-RECEIPT',
    amount,
    currency: donation.currency || 'usd',
    created_at: donation.created_at ?? null,
    donation_date: donationDate,
    donor_name: donation.donor_name ?? null,
    donor_email: donation.donor_email ?? null,
    payment_method: donation.payment_method ?? null,
    stripe_payment_id: donation.stripe_payment_intent_id ?? null,
    tax_deductible_amount: donation.deductible_amount ?? amount,
    tax_year: donationDate ? new Date(donationDate).getFullYear() : null,
    nonprofit_name: nonprofit?.name ?? null,
    nonprofit_ein: nonprofit?.ein ?? null,
    nonprofit_address: nonprofit?.address ?? nonprofit?.mailing_address ?? null,
  };
};

export interface DonationRowProps {
  donation: DonationRowDonation;
  /** Resolved program name for donation.program_id; chip is omitted when absent. */
  programLabel?: string;
  /** Selected gift opens the receipt, coding, and donor detail beside the arrivals. */
  isSelected?: boolean;
  onSelectGift?: (donation: DonationRowDonation) => void;
  onOpenMappings?: (donation: DonationRowDonation) => void;
}

const statusBadgeStyle = (background: string, color: string): React.CSSProperties => ({
  fontSize: '0.62rem',
  fontWeight: '700',
  padding: '0.2rem 0.5rem',
  borderRadius: '6px',
  background,
  color,
  textTransform: 'uppercase',
});

const actionBtnStyle: React.CSSProperties = {
  fontSize: '0.66rem',
  fontWeight: 700,
  padding: '0.2rem 0.55rem',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'transparent',
  color: 'var(--ml-color-text-primary, #1a1a1a)',
  cursor: 'pointer',
};

const DonationRow = ({
  donation,
  programLabel,
  isSelected = false,
  onSelectGift,
  onOpenMappings,
}: DonationRowProps) => {
  const source = getSourceMeta(
    donation.source ||
      (donation.salesforce_opportunity_id ? 'salesforce' : '') ||
      (donation.stripe_payment_intent_id ? 'stripe' : '') ||
      'mindlight',
  );
  const SourceIcon = source.icon;
  const status = donation.status || null;
  const isOtherStatus = Boolean(status) && status !== 'pending' && status !== 'completed';
  const donorLabel = donation.donor_name || donation.donor_email || 'Anonymous';

  return (
    <div
      data-selected={isSelected ? 'true' : undefined}
      style={{
        display: 'grid',
        gridTemplateColumns: '2fr 1.5fr 1fr 1fr 1fr',
        gap: '1rem',
        padding: '0.85rem 1.25rem',
        background: isSelected
          ? 'var(--ml-color-surface-muted)'
          : FINANCIAL_NEUTRAL_SURFACE.background,
        alignItems: 'center',
        borderBottom: '1px solid rgba(0,0,0,0.04)',
      }}
    >
      <div>
        <div className="text-sm font-bold text-primary">{donorLabel}</div>
        {donation.donor_email && donation.donor_name && (
          <div className="text-xs text-secondary">{donation.donor_email}</div>
        )}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            flexWrap: 'wrap',
            marginTop: '0.25rem',
          }}
        >
          {programLabel && (
            <span
              data-testid="donation-program-chip"
              style={statusBadgeStyle('rgba(34, 197, 94,0.08)', '#22c55e')}
            >
              {programLabel}
            </span>
          )}
          {onSelectGift && (
            <button
              type="button"
              onClick={() => onSelectGift(donation)}
              aria-label={`Receipt and donor for ${donorLabel}`}
              style={actionBtnStyle}
            >
              {status === 'completed' ? 'Receipt & donor' : 'Inspect gift'}
            </button>
          )}
          {onOpenMappings && (
            <button
              type="button"
              onClick={() => onOpenMappings(donation)}
              aria-label={`Correct coding rule for ${donorLabel}`}
              style={actionBtnStyle}
            >
              {programLabel ? 'Change rule' : 'Code with Phil'}
            </button>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <div
          style={{
            width: '22px',
            height: '22px',
            borderRadius: '6px',
            background: `${source.color}12`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SourceIcon size={12} color={source.color} />
        </div>
        <span className="text-xs font-semibold text-secondary">{source.label}</span>
      </div>
      <div className="text-xs text-secondary">
        {donation.created_at
          ? new Date(donation.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: '2-digit',
            })
          : ''}
      </div>
      <div>
        {donation.is_recurring && (
          <span
            style={{
              ...statusBadgeStyle('rgba(139,92,246,0.08)', '#22c55e'),
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <Repeat size={9} /> Recurring
            {donation.recurring_interval ? ` (${donation.recurring_interval})` : ''}
          </span>
        )}
        {status === 'pending' && (
          <span style={statusBadgeStyle('rgba(245,158,11,0.08)', '#f59e0b')}>Pending</span>
        )}
        {status === 'completed' && !donation.is_recurring && (
          <span style={statusBadgeStyle('rgba(34, 197, 94,0.08)', '#22c55e')}>Completed</span>
        )}
        {isOtherStatus && (
          <span
            data-testid="donation-status-label"
            style={statusBadgeStyle('rgba(239,68,68,0.08)', '#b91c1c')}
          >
            {status}
          </span>
        )}
      </div>
      <div className="text-sm font-black text-primary" style={{ textAlign: 'right' }}>
        {fmt(donation.amount)}
      </div>
    </div>
  );
};

export default DonationRow;
