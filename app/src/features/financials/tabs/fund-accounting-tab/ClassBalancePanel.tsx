import { Layers } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import ConnectSourceCTA from '@components/ui/ConnectSourceCTA';
import FinanceCard from '../../components/FinanceCard';
import cardStyles from '../../components/financeCard.module.css';
import { classLabel, formatMoney, getTypeColor } from './helpers';
import { FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
import styles from './funds.module.css';

export type FundClassRow = {
  fund_class: string | null;
  total_amount: number | null;
  transaction_count: number | null;
  last_transaction_at?: string | null;
};

interface ClassBalancePanelProps {
  loading: boolean;
  error: string | null;
  rows: FundClassRow[];
}

/**
 * Restriction-class totals from v_fund_class_balances. Distinct from the named
 * fund register: labeled as ledger-class so an empty register cannot look like $0.
 */
const ClassBalancePanel = ({ loading, error, rows }: ClassBalancePanelProps) => (
  <FinanceCard icon={Layers} title="Restriction by ledger class" data-testid="class-balances">
    <p className={cardStyles.utility}>
      Summed from financial transactions by fund_type. Not the named fund register.
    </p>

    {loading ? <SurfaceState state="loading" shape="lines" label="Loading class totals" /> : null}

    {!loading && error ? (
      <SurfaceState
        state="error"
        title="Class totals could not be loaded"
        message={error}
        accent={FINANCIAL_TAB_ACCENT}
      />
    ) : null}

    {!loading && !error && rows.length === 0 ? (
      <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--ml-color-text-muted, #666)' }}>
        <ConnectSourceCTA
          reason="No ledger activity with a restriction class yet. Code transactions, or connect a source, before class totals can appear."
          label="Connect books or bank"
          accent={FINANCIAL_TAB_ACCENT}
        />
      </p>
    ) : null}

    {!loading && !error && rows.length > 0 ? (
      <div className={styles.classGrid}>
        {rows.map((row) => {
          const key = row.fund_class || 'unclassified';
          const color = getTypeColor(key);
          return (
            <div
              key={key}
              className={styles.classTile}
              style={{ '--fund-hue': color } as React.CSSProperties}
            >
              <div
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  color: 'var(--ml-color-text-muted, #888)',
                  marginBottom: '0.35rem',
                }}
              >
                {classLabel(key)}
              </div>
              <div
                style={{
                  fontSize: '1.35rem',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                {formatMoney(row.total_amount)}
              </div>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--ml-color-text-muted, #888)',
                  marginTop: '0.25rem',
                }}
              >
                {Number(row.transaction_count || 0).toLocaleString()} transactions
              </div>
            </div>
          );
        })}
      </div>
    ) : null}
  </FinanceCard>
);

export default ClassBalancePanel;
