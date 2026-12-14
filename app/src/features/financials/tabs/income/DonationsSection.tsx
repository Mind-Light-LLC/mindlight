import React, { useMemo, useState } from 'react';
import { HandCoins } from 'lucide-react';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { downloadDonationReceipt } from '@lib/export/donationReceiptPDF';
import FinanceCard from '../../components/FinanceCard';
import cardStyles from '../../components/financeCard.module.css';
import {
  fmt,
  getSourceMeta,
  toReceipt,
  type DonationRowDonation,
  type ReceiptsDonorsNonprofit,
} from './DonationRow';
import styles from './moneyIn.module.css';
import { KpiCards } from './donations-section/KpiCards';
import { DonationsTable } from './donations-section/DonationsTable';

export interface DonationsSectionProps {
  donations?: DonationRowDonation[];
  revenue?: { donations?: { ytd?: number; pending?: number } } | null;
  programLabels?: Record<string, string>;
  nonprofit?: ReceiptsDonorsNonprofit;
  selectedGiftId?: string | null;
  onSelectGift?: (donation: DonationRowDonation | null) => void;
  onOpenMappings?: (donation: DonationRowDonation) => void;
}

/**
 * The arrival ledger: "Money arriving" as one card, the four headline figures
 * first and the rows under them. This is the work on Money In, and since
 * 2026-09-14 (T377) it is the first thing on the tab.
 *
 * Reshaped (Board 21): selecting a gift row opens its receipt, coding, and
 * donor detail beside the arrivals instead of requiring a separate tab.
 */
const DonationsSection = ({
  donations = [],
  revenue = null,
  programLabels = {},
  nonprofit = {},
  selectedGiftId: controlledGiftId,
  onSelectGift,
  onOpenMappings,
}: DonationsSectionProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [internalGiftId, setInternalGiftId] = useState<string | null>(null);

  /** Optional program_id to program-name map; rows without a match show no chip. */
  const programLabelMap: Record<string, string> = programLabels || {};

  const activeGiftId = controlledGiftId !== undefined ? controlledGiftId : internalGiftId;
  const selectedGift = useMemo(
    () =>
      activeGiftId ? (donations.find((d) => d.id === activeGiftId) ?? donations[0] ?? null) : null,
    [activeGiftId, donations],
  );

  const selectGift = (gift: DonationRowDonation | null) => {
    setInternalGiftId(gift?.id ?? null);
    onSelectGift?.(gift);
  };

  const r = useMemo(() => revenue || { donations: { ytd: 0, pending: 0 } }, [revenue]);

  // Compute stats
  const stats = useMemo(() => {
    const completed = donations.filter((d) => d.status === 'completed');
    const pending = donations.filter((d) => d.status === 'pending');
    const recurring = donations.filter((d) => d.is_recurring && d.status === 'completed');
    const uniqueDonors = new Set(
      donations.map((d) => d.donor_email || d.donor_name).filter(Boolean),
    ).size;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonth = completed
      .filter((d) => (d.created_at ? new Date(d.created_at) >= startOfMonth : false))
      .reduce((s, d) => s + parseFloat(String(d.amount || 0)), 0);

    return {
      totalYTD:
        r.donations?.ytd || completed.reduce((s, d) => s + parseFloat(String(d.amount || 0)), 0),
      thisMonth,
      pendingAmount:
        r.donations?.pending || pending.reduce((s, d) => s + parseFloat(String(d.amount || 0)), 0),
      pendingCount: pending.length,
      recurringMonthly: recurring.reduce((s, d) => s + parseFloat(String(d.amount || 0)), 0),
      recurringCount: recurring.length,
      donorCount: uniqueDonors,
      avgDonation:
        completed.length > 0
          ? completed.reduce((s, d) => s + parseFloat(String(d.amount || 0)), 0) / completed.length
          : 0,
    };
  }, [donations, r]);

  // Filter donations
  const filteredDonations = useMemo(() => {
    return donations.filter((d) => {
      if (filterType === 'recurring' && !d.is_recurring) return false;
      if (filterType === 'one_time' && d.is_recurring) return false;
      if (filterType === 'pending' && d.status !== 'pending') return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const name = (d.donor_name || '').toLowerCase();
        const email = (d.donor_email || '').toLowerCase();
        if (!name.includes(q) && !email.includes(q)) return false;
      }
      return true;
    });
  }, [donations, filterType, searchQuery]);

  const count = donations.length;
  const selectedDonorName = selectedGift?.donor_name || selectedGift?.donor_email || 'Anonymous';
  const selectedProgramLabel = selectedGift?.program_id
    ? programLabelMap[selectedGift.program_id]
    : undefined;
  const selectedSource = selectedGift
    ? getSourceMeta(
        selectedGift.source ||
          (selectedGift.salesforce_opportunity_id ? 'salesforce' : '') ||
          (selectedGift.stripe_payment_intent_id ? 'stripe' : '') ||
          'mindlight',
      ).label
    : '';

  return (
    <FinanceCard
      icon={HandCoins}
      title="Money arriving"
      trailing={
        count > 0 ? (
          <span className={cardStyles.countPill} style={{ color: 'var(--ml-finance-series-2)' }}>
            {count} {count === 1 ? 'gift' : 'gifts'}
          </span>
        ) : undefined
      }
      data-testid="money-arriving"
    >
      <KpiCards stats={stats} />

      <div className={selectedGift ? cardStyles.twoCol : undefined}>
        <div>
          <DonationsTable
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterType={filterType}
            setFilterType={setFilterType}
            filteredDonations={filteredDonations}
            programLabelMap={programLabelMap}
            selectedGiftId={selectedGift?.id ?? null}
            onSelectGift={(gift) => selectGift(gift)}
            onOpenMappings={onOpenMappings}
          />
        </div>

        {selectedGift && (
          <section aria-label="Gift detail" className={styles.giftDetailCard}>
            <div className={styles.stripKickerRow}>
              <span className={styles.stripKicker}>The gift, its receipt, its donor</span>
              <span className={styles.stripSub}>was the Receipts and Donors tab</span>
            </div>

            <div>
              <h3 className={styles.sheetTitle}>
                {fmt(selectedGift.amount)} from {selectedDonorName}
              </h3>
              <p className="text-xs text-secondary" style={{ margin: '0.2rem 0 0' }}>
                {selectedSource}
                {selectedGift.donor_email ? ` · ${selectedGift.donor_email}` : ''}
              </p>
            </div>

            <div className={styles.giftDetailRow}>
              <div>
                <div className="text-xs font-bold text-primary">
                  {selectedGift.status === 'completed'
                    ? 'Receipt ready (IRS 501(c)(3) language)'
                    : 'Receipt waits until gift completes'}
                </div>
                <div className="text-xs text-secondary">
                  No goods or services provided in exchange.
                </div>
              </div>
              {selectedGift.status === 'completed' && (
                <button
                  type="button"
                  onClick={() =>
                    downloadDonationReceipt(toReceipt(selectedGift, nonprofit), nonprofit)
                  }
                  className={styles.pillBtn}
                >
                  Download receipt
                </button>
              )}
            </div>

            <div className={styles.giftDetailRow}>
              <div>
                <div className="text-xs font-bold text-primary">
                  {selectedProgramLabel
                    ? `Coded to ${selectedProgramLabel}`
                    : 'Coded to 4100 · Individual contributions (unrestricted)'}
                </div>
                <div className="text-xs text-secondary">
                  Rule learned from prior gifts · Phil can update this rule.
                </div>
              </div>
              {onOpenMappings && (
                <button
                  type="button"
                  onClick={() => onOpenMappings(selectedGift)}
                  className={styles.pillBtn}
                >
                  Change
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => dispatchDashboardTabNavigation('donors', 'Open donor')}
                className={styles.pillBtnPrimary}
              >
                Open donor
              </button>
              <button type="button" onClick={() => selectGift(null)} className={styles.pillBtn}>
                Close detail
              </button>
            </div>
          </section>
        )}
      </div>
    </FinanceCard>
  );
};

export default DonationsSection;
