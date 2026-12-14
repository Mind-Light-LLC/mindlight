import React from 'react';
import cardStyles from '../../components/financeCard.module.css';
import { formatCashBalance, type CashBalanceGroup } from '../../utils/cashAccountsModel';

/** The recorded totals, by currency and source, at the top of the Cash accounts card. */
export default function LiquidityHeader({ groups }: { groups: CashBalanceGroup[] }) {
  return (
    <div style={{ marginBottom: '1rem' }}>
      <p className={cardStyles.utility}>
        Balances stay separate by currency and source. These records are not a live cash forecast.
      </p>
      <div className={cardStyles.figures}>
        {groups.map((group) => (
          <div key={`${group.currency}:${group.source}`} className={cardStyles.figure}>
            <span>{group.source === 'manual' ? 'Manual balances' : 'Bank-linked snapshots'}</span>
            <b>{formatCashBalance(group.amount, group.currency)}</b>
            <small>
              {group.count} account{group.count === 1 ? '' : 's'} ·{' '}
              {group.asOf
                ? `Oldest balance date ${group.asOf}`
                : 'Balance date not recorded for every account'}
            </small>
          </div>
        ))}
      </div>
    </div>
  );
}
