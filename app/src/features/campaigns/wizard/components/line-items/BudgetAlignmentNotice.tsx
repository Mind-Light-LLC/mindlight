import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatLineItemCurrency } from './lineItemUtils';
import type { LineItemBudget } from './types';

type Props = {
  budget: LineItemBudget;
  hasItems: boolean;
};

export function BudgetAlignmentNotice({ budget, hasItems }: Props) {
  const { totalBudget, campaignGoal, budgetPercentage } = budget;
  if (!hasItems || campaignGoal <= 0 || budgetPercentage <= 0) return null;

  if (budgetPercentage > 100) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          marginTop: '1rem',
          padding: '0.75rem 1rem',
          background: 'rgba(239,68,68,0.04)',
          border: '1px solid rgba(239,68,68,0.15)',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.5rem',
        }}
      >
        <AlertTriangle size={16} color="#ef4444" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
        <div>
          <div
            style={{
              fontSize: '0.78rem',
              fontWeight: '700',
              color: 'var(--ml-color-status-danger, #dc2626)',
              marginBottom: '0.15rem',
            }}
          >
            Line items exceed campaign goal
          </div>
          <div style={{ fontSize: '0.7rem', color: '#888', lineHeight: '1.4' }}>
            Your line items total {formatLineItemCurrency(totalBudget)} but your campaign goal is{' '}
            {formatLineItemCurrency(campaignGoal)}. Consider increasing the goal or adjusting item
            quantities.
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        marginTop: '1rem',
        padding: '0.75rem 1rem',
        background: 'rgba(34,197,94,0.04)',
        border: '1px solid rgba(34,197,94,0.15)',
        borderRadius: '10px',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      <CheckCircle2 size={16} color="#22c55e" style={{ flexShrink: 0 }} />
      <span style={{ fontSize: '0.75rem', fontWeight: '600', color: '#16a34a' }}>
        Budget aligned - line items cover {budgetPercentage}% of your campaign goal
      </span>
    </motion.div>
  );
}
