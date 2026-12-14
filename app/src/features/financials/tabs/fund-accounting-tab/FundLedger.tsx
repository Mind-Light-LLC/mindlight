import React from 'react';
import { motion } from 'framer-motion';
import { Wallet, Clock, Shield, Trash2, Link2 } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
import { formatMoney, getRestrictionPill, getTypeColor, getTypeLabel } from './helpers';
import styles from './funds.module.css';

export type LedgerFund = {
  id: string;
  name: string;
  type: string;
  balance?: number | null;
  expires_at?: string | null;
  program_id?: string | null;
  restriction_type?: string | null;
  description?: string | null;
};

interface FundLedgerProps {
  loading: boolean;
  funds: LedgerFund[];
  isDeleting: boolean;
  handleDeleteFund: (fundId: string) => void;
  error?: string | null;
  programLabels: Record<string, string>;
  /** fundId → grant application labels */
  grantLabelsByFund: Record<string, string[]>;
  /** fundId → summed donation inflows when linked; null means unknown/unlinked */
  inflowByFund: Record<string, number | null>;
}

const TypeIcon = ({ type, color }: { type: string; color: string }) => {
  if (type === 'temporarily') return <Clock size={20} color={color} />;
  if (type === 'permanently') return <Shield size={20} color={color} />;
  return <Wallet size={20} color={color} />;
};

const askPhilEligibleCharges = (fundName: string) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt: `What charges are eligible against the "${fundName}" restricted fund, and what remains before its spend-down date?`,
        modeKey: 'phil',
        submitImmediately: true,
      },
    }),
  );
};

const FundLedger = ({
  loading,
  funds,
  isDeleting,
  handleDeleteFund,
  error,
  programLabels,
  grantLabelsByFund,
  inflowByFund,
}: FundLedgerProps) => {
  if (loading) {
    return <SurfaceState state="loading" shape="rows" lines={3} label="Loading fund ledger" />;
  }

  if (error) {
    return (
      <SurfaceState
        state="error"
        title="Fund balances could not be loaded"
        message={`This is a read failure, not an empty ledger. Reload the tab; if it persists the funds you have are still saved. (${error})`}
        accent={FINANCIAL_TAB_ACCENT}
      />
    );
  }

  if (funds.length === 0) {
    return (
      <SurfaceState
        state="empty"
        icon={Shield}
        title="No named funds in the register"
        description="Restriction class totals (when present) come from the ledger. Add a named fund to track purpose, remaining balance, and program or grant links. Empty is not the same as $0."
        accent={FINANCIAL_TAB_ACCENT}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div className={styles.head} aria-hidden="true">
        <span>Fund</span>
        <span>Links</span>
        <span>In</span>
        <span>Out</span>
        <span className={styles.right}>Remaining</span>
        <span />
      </div>

      {funds.map((fund) => {
        const color = getTypeColor(fund.type);
        const programName = fund.program_id ? programLabels[fund.program_id] : null;
        const grants = grantLabelsByFund[fund.id] || [];
        const inflow = inflowByFund[fund.id];
        const hasInflow = typeof inflow === 'number';

        return (
          <motion.div
            key={fund.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={styles.row}
            style={{ '--fund-hue': color } as React.CSSProperties}
          >
            <div
              className={styles.fund}
              style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: `${color}15`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <TypeIcon type={fund.type} color={color} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 700,
                    textOverflow: 'ellipsis',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {fund.name}{' '}
                  <span
                    style={{
                      display: 'inline-block',
                      marginLeft: 6,
                      padding: '0.1rem 0.45rem',
                      borderRadius: 999,
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      background: `${color}18`,
                      color,
                      verticalAlign: 'middle',
                    }}
                  >
                    {getRestrictionPill(fund.type)}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    color,
                    textTransform: 'uppercase',
                    fontWeight: 700,
                    marginTop: 2,
                  }}
                >
                  {getTypeLabel(fund.type)}
                  {fund.expires_at &&
                    ` · Spend-down by ${new Date(fund.expires_at).toLocaleDateString()} · Expires ${new Date(fund.expires_at).toLocaleDateString()}`}
                </div>
                <div
                  style={{
                    fontSize: '0.74rem',
                    color: 'var(--ml-color-text-muted)',
                    marginTop: 2,
                  }}
                >
                  {hasInflow
                    ? `${formatMoney(fund.balance)} of ${formatMoney(inflow)} remains`
                    : `${formatMoney(fund.balance)} remaining`}
                </div>
              </div>
            </div>

            <div
              className={styles.links}
              style={{ fontSize: '0.78rem', color: 'var(--ml-color-text-muted, #555)' }}
            >
              {programName || grants.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {programName && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Link2 size={12} /> Program · {programName}
                    </span>
                  )}
                  {grants.map((label) => (
                    <span
                      key={label}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Link2 size={12} /> Grant · {label}
                    </span>
                  ))}
                </div>
              ) : (
                <span style={{ color: 'var(--ml-color-text-muted, #888)' }}>
                  No program or grant link
                </span>
              )}
            </div>

            <div className={styles.cell} style={{ fontWeight: 700, fontSize: '0.9rem' }}>
              <span className={styles.cellLabel}>In</span>
              {hasInflow ? (
                formatMoney(inflow)
              ) : (
                <span
                  title="No donations linked to this fund yet"
                  style={{ color: 'var(--ml-color-text-muted, #888)' }}
                >
                  —
                </span>
              )}
            </div>
            <div className={styles.cell} style={{ fontWeight: 700, fontSize: '0.9rem' }}>
              <span className={styles.cellLabel}>Out</span>
              <span
                title="Spend is not linked to named funds yet (ledger has no fund_id on prod)"
                style={{ color: 'var(--ml-color-text-muted, #888)' }}
              >
                —
              </span>
            </div>
            <div
              className={`${styles.cell} ${styles.right}`}
              style={{ fontSize: '1.05rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
            >
              <span className={styles.cellLabel}>Remaining</span>
              {formatMoney(fund.balance)}
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              {fund.type === 'temporarily' || fund.type === 'temporarily_restricted' ? (
                <button
                  type="button"
                  onClick={() => askPhilEligibleCharges(fund.name)}
                  style={{
                    padding: '0.35rem 0.65rem',
                    borderRadius: 8,
                    border: '1px solid var(--ml-color-border-subtle)',
                    background: 'transparent',
                    color: 'var(--ml-color-text-primary)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Eligible charges
                </button>
              ) : (
                <span
                  style={{
                    padding: '0.2rem 0.55rem',
                    borderRadius: 999,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color: 'var(--ml-color-text-muted)',
                    background: 'var(--ml-color-border-subtle)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {fund.type === 'permanently' || fund.type === 'permanently_restricted'
                    ? 'Designated'
                    : 'Spend freely'}
                </span>
              )}
              <button
                type="button"
                onClick={() => handleDeleteFund(fund.id)}
                disabled={isDeleting}
                aria-label={`Delete ${fund.name}`}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ml-color-text-muted, #888)',
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  padding: '0.5rem',
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};

export default FundLedger;
