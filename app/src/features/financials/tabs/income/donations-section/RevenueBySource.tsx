import React from 'react';
import { motion } from 'framer-motion';
import { TrendingUp } from 'lucide-react';

import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';

export const RevenueBySource = ({ dataSourceRevenue, donations }) => (
  <FinanceCard icon={TrendingUp} title="Revenue by source" data-testid="revenue-by-source">
    <p className={cardStyles.utility}>
      Which rail each recorded gift arrived on, across {donations.length} transaction
      {donations.length !== 1 ? 's' : ''}.
    </p>
    {dataSourceRevenue.length > 0 ? (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {dataSourceRevenue.map((item, i) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.source}
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.07 }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.5rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '8px',
                      background: `${item.color}12`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={14} color={item.color} />
                  </div>
                  <span
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: '700',
                      color: 'var(--ml-color-text-primary, #333)',
                    }}
                  >
                    {item.label}
                  </span>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      color: 'var(--ml-color-text-muted, #aaa)',
                      fontWeight: '600',
                    }}
                  >
                    {item.count} transactions
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: '800',
                      color: 'var(--ml-color-text-primary, #1a1a1a)',
                    }}
                  >
                    ${item.amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: '800',
                      color: item.color,
                      background: `${item.color}10`,
                      padding: '0.15rem 0.5rem',
                      borderRadius: '6px',
                    }}
                  >
                    {item.pct.toFixed(1)}%
                  </span>
                </div>
              </div>
              <div
                style={{
                  width: '100%',
                  height: '6px',
                  background: FINANCIAL_NEUTRAL_SURFACE.background,
                  borderRadius: '3px',
                  overflow: 'hidden',
                }}
              >
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${item.pct}%` }}
                  transition={{ duration: 0.7, delay: i * 0.08, ease: 'easeOut' }}
                  style={{
                    height: '100%',
                    background: `linear-gradient(90deg, ${item.color}, ${item.color}cc)`,
                    borderRadius: '3px',
                  }}
                />
              </div>
            </motion.div>
          );
        })}
      </div>
    ) : (
      <div
        style={{
          textAlign: 'center',
          padding: '2.5rem',
          background: 'var(--ml-color-surface-muted)',
          borderRadius: '14px',
          border: '2px dashed var(--ml-color-border-strong)',
        }}
      >
        <TrendingUp size={32} color="#22c55e" style={{ opacity: 0.3, marginBottom: '0.75rem' }} />
        <h4
          style={{
            fontSize: '0.95rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            margin: '0 0 0.4rem',
          }}
        >
          No Source Data Yet
        </h4>
        <p style={{ fontSize: '0.82rem', color: 'var(--ml-color-text-muted, #888)', margin: 0 }}>
          Donation sources will appear here as they come in through Stripe, Salesforce, CSV imports,
          and more.
        </p>
      </div>
    )}
  </FinanceCard>
);
