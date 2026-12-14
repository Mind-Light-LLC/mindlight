import React from 'react';
import cardStyles from '../../../components/financeCard.module.css';
import { fmtCompact } from '../../../utils/incomeFormatters';
import { fmt } from '../DonationRow';

interface DonationStats {
  totalYTD: number;
  thisMonth: number;
  pendingAmount: number;
  pendingCount: number;
  recurringMonthly: number;
  recurringCount: number;
  donorCount: number;
  avgDonation: number;
}

interface KpiCardsProps {
  stats: DonationStats;
}

/**
 * The four headline figures of the arrival ledger, as a row at the top of
 * its card. They were four separate tiles above a separate table card until
 * 2026-09-14 (T377); one card now holds the figures and the rows they
 * summarise. Pending money keeps its warning hue when there is any.
 */
export const KpiCards = ({ stats }: KpiCardsProps) => (
  <div className={cardStyles.figures} style={{ marginBottom: '1.1rem' }}>
    <div className={cardStyles.figure}>
      <span>Donations, year to date</span>
      <b>{fmtCompact(stats.totalYTD)}</b>
      <small>
        {stats.thisMonth > 0 ? `${fmt(stats.thisMonth)} this month` : 'Nothing this month yet'}
      </small>
    </div>
    <div className={cardStyles.figure}>
      <span>Recurring, monthly</span>
      <b>{fmt(stats.recurringMonthly)}</b>
      <small>
        {stats.recurringCount} active recurring donor{stats.recurringCount !== 1 ? 's' : ''}
      </small>
    </div>
    <div className={cardStyles.figure}>
      <span>Unique donors</span>
      <b>{stats.donorCount}</b>
      <small>
        {stats.avgDonation > 0 ? `Average gift ${fmt(stats.avgDonation)}` : 'No gift data'}
      </small>
    </div>
    <div className={cardStyles.figure}>
      <span>Pending</span>
      <b style={stats.pendingAmount > 0 ? { color: 'var(--ml-color-warning)' } : undefined}>
        {fmt(stats.pendingAmount)}
      </b>
      <small>
        {stats.pendingCount} pending transaction{stats.pendingCount !== 1 ? 's' : ''}
      </small>
    </div>
  </div>
);
