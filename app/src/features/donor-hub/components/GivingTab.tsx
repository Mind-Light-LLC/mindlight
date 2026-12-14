import { Download, Receipt } from 'lucide-react';
import { EmptyState } from '@components/ui/glass';
import { downloadDonationReceipt } from '@lib/export/donationReceiptPDF';
import { donationStatusLabel, formatUsd, isReceiptEligible } from '../lib/giving';
import { doneeFromRow, toDonorReceipt } from '../lib/toDonorReceipt';
import type { DonorDonationRow } from '../types';

export interface GivingTabProps {
  donations: DonorDonationRow[];
  donationsLoading: boolean;
  completedTotal: number;
}

/**
 * Giving history: date, organization, amount, real status label. The header
 * total counts completed rows only, and receipt downloads exist only for
 * completed rows whose nonprofit join resolved (the donee on the PDF).
 */
const GivingTab = ({ donations, donationsLoading, completedTotal }: GivingTabProps) => {
  if (donationsLoading) {
    return <div style={{ fontSize: '0.7rem', color: '#888' }}>Loading donations…</div>;
  }

  if (donations.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        size="sm"
        title="No donations yet"
        description="Donations appear here once one completes."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{
          fontSize: '0.62rem',
          color: '#D4AF37',
          fontFamily: 'Manrope, sans-serif',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
        }}
      >
        Completed total: {formatUsd(completedTotal)}
      </div>
      {donations.map((row) => {
        const showReceipt = isReceiptEligible(row) && row.nonprofits !== null;
        return (
          <div
            key={row.id}
            style={{
              padding: '0.8rem',
              background: 'rgba(255,255,255,0.02)',
              borderRadius: '10px',
              display: 'flex',
              gap: '0.8rem',
              alignItems: 'center',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.nonprofits?.name ?? 'Organization'}
              </div>
              <div style={{ fontSize: '0.58rem', color: '#888', marginTop: '0.15rem' }}>
                {row.created_at ? new Date(row.created_at).toLocaleDateString() : ''}
                {' · '}
                {donationStatusLabel(row.status)}
                {row.is_recurring ? ' · Recurring' : ''}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 800, fontSize: '0.78rem' }}>
                {formatUsd(Number(row.amount) || 0)}
              </div>
              {showReceipt && (
                <button
                  type="button"
                  onClick={() => downloadDonationReceipt(toDonorReceipt(row), doneeFromRow(row))}
                  aria-label={`Download receipt for ${row.nonprofits?.name ?? 'donation'}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    marginTop: '0.35rem',
                    padding: '0.25rem 0.55rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(212, 175, 55, 0.3)',
                    background: 'transparent',
                    fontSize: '0.58rem',
                    fontWeight: 700,
                    color: '#D4AF37',
                    cursor: 'pointer',
                  }}
                >
                  <Download size={11} aria-hidden="true" /> Receipt
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default GivingTab;
