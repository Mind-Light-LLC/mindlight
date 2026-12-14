import { motion } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { formatLineItemCurrency } from './lineItemUtils';
import type { LineItemBudget } from './types';
import { neutralGlass } from '@styles/accentGlass';

type Props = {
  budget: LineItemBudget;
};

export function BudgetSummary({ budget }: Props) {
  const { totalBudget, campaignGoal, budgetPercentage, criticalTotal, categoryBreakdown } = budget;
  const overGoal = budgetPercentage > 100;

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        padding: '1rem 1.25rem',
        background:
          'linear-gradient(135deg, rgba(37, 99, 235,0.06) 0%, rgba(37, 99, 235,0.02) 100%)',
        border: '1px solid rgba(37, 99, 235,0.15)',
        borderRadius: '16px',
        marginBottom: '1.25rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
          <span
            style={{
              fontSize: '1.4rem',
              fontWeight: '900',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              letterSpacing: '-0.02em',
            }}
          >
            {formatLineItemCurrency(totalBudget)}
          </span>
          <span style={{ fontSize: '0.72rem', fontWeight: '600', color: '#888' }}>
            total line items budget
          </span>
        </div>
        {campaignGoal > 0 && (
          <GoalBadge
            campaignGoal={campaignGoal}
            budgetPercentage={budgetPercentage}
            overGoal={overGoal}
          />
        )}
      </div>

      {campaignGoal > 0 && <GoalProgress budgetPercentage={budgetPercentage} overGoal={overGoal} />}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
        {categoryBreakdown.map((category) => (
          <div
            key={category.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.2rem 0.5rem',
              borderRadius: '12px',
              background: `${category.color}10`,
              border: `1px solid ${category.color}25`,
              fontSize: '0.65rem',
              fontWeight: '600',
              color: category.color,
            }}
          >
            <category.icon size={10} />
            {category.label}: {formatLineItemCurrency(category.total)}
          </div>
        ))}
        {criticalTotal > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.2rem 0.5rem',
              borderRadius: '12px',
              background: 'rgba(239,68,68,0.06)',
              border: '1px solid rgba(239,68,68,0.15)',
              fontSize: '0.65rem',
              fontWeight: '700',
              color: '#ef4444',
            }}
          >
            <AlertTriangle size={10} />
            Critical: {formatLineItemCurrency(criticalTotal)}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function GoalBadge({
  campaignGoal,
  budgetPercentage,
  overGoal,
}: {
  campaignGoal: number;
  budgetPercentage: number;
  overGoal: boolean;
}) {
  return (
    <div
      style={{
        padding: '0.25rem 0.6rem',
        borderRadius: '20px',
        fontSize: '0.7rem',
        fontWeight: '700',
        background: overGoal ? 'rgba(239,68,68,0.08)' : 'rgba(34,197,94,0.08)',
        color: overGoal ? '#ef4444' : '#16a34a',
        border: `1px solid ${overGoal ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.2)'}`,
      }}
    >
      {budgetPercentage}% of {formatLineItemCurrency(campaignGoal)} goal
    </div>
  );
}

function GoalProgress({
  budgetPercentage,
  overGoal,
}: {
  budgetPercentage: number;
  overGoal: boolean;
}) {
  return (
    <div
      style={{
        width: '100%',
        height: '6px',
        ...neutralGlass(),
        borderRadius: '3px',
        overflow: 'hidden',
        marginBottom: '0.75rem',
      }}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(budgetPercentage, 100)}%` }}
        transition={{ duration: 0.5 }}
        style={{
          height: '100%',
          background: overGoal
            ? 'linear-gradient(90deg, var(--ml-color-status-danger, #ef4444), var(--ml-color-status-danger, #dc2626))'
            : 'linear-gradient(90deg, var(--ml-color-text-primary, #2563EB), var(--ml-color-text-primary, #F4E5B1))',
          borderRadius: '3px',
        }}
      />
    </div>
  );
}
