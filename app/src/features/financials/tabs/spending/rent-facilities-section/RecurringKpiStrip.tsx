import React from 'react';
import { Building2, Calendar, TrendingUp } from 'lucide-react';
import { colors } from '@styles/tokens';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import { fmtCents } from './helpers';

export interface NextDueSummary {
  days: number;
  name: string;
  amount: number;
}

export interface RecurringKpiStripProps {
  totalMonthlyCents: number;
  totalAnnualCents: number;
  expenseCount: number;
  nextDue: NextDueSummary | null;
}

export function RecurringKpiStrip({
  totalMonthlyCents,
  totalAnnualCents,
  expenseCount,
  nextDue,
}: RecurringKpiStripProps) {
  const isSoon = Boolean(nextDue && nextDue.days <= 5);
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
        gap: '1rem',
      }}
    >
      <div
        style={{
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          borderRadius: '20px',
          padding: '1.35rem',
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: 'rgba(34, 197, 94, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '0.7rem',
          }}
        >
          <Building2 size={20} color={FINANCIAL_TAB_ACCENT} />
        </div>
        <div
          style={{
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted)',
            fontWeight: 600,
            marginBottom: '0.25rem',
          }}
        >
          Monthly Recurring
        </div>
        <div
          style={{
            fontSize: '1.45rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary)',
          }}
        >
          {fmtCents(totalMonthlyCents)}
        </div>
        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--ml-color-text-muted)',
            marginTop: '0.25rem',
          }}
        >
          {`${expenseCount} recurring ${expenseCount === 1 ? 'schedule' : 'schedules'}`}
        </div>
      </div>

      <div
        style={{
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          borderRadius: '20px',
          padding: '1.35rem',
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: 'rgba(34, 197, 94, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '0.7rem',
          }}
        >
          <TrendingUp size={20} color={FINANCIAL_TAB_ACCENT} />
        </div>
        <div
          style={{
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted)',
            fontWeight: 600,
            marginBottom: '0.25rem',
          }}
        >
          Annual Projection
        </div>
        <div
          style={{
            fontSize: '1.45rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary)',
          }}
        >
          {fmtCents(totalAnnualCents)}
        </div>
        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--ml-color-text-muted)',
            marginTop: '0.25rem',
          }}
        >
          Based on active schedules
        </div>
      </div>

      <div
        style={{
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          border: isSoon
            ? '1px solid rgba(239, 68, 68, 0.2)'
            : '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          borderRadius: '20px',
          padding: '1.35rem',
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: isSoon ? 'rgba(239, 68, 68, 0.08)' : 'rgba(245, 158, 11, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '0.7rem',
          }}
        >
          <Calendar size={20} color={isSoon ? colors.error : colors.warning} />
        </div>
        <div
          style={{
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted)',
            fontWeight: 600,
            marginBottom: '0.25rem',
          }}
        >
          Next Payment Due
        </div>
        <div
          style={{
            fontSize: '1.45rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary)',
          }}
        >
          {nextDue ? (nextDue.days === 0 ? 'Today' : `${nextDue.days} days`) : 'All paid'}
        </div>
        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--ml-color-text-muted)',
            marginTop: '0.25rem',
          }}
        >
          {nextDue ? `${nextDue.name} · ${fmtCents(nextDue.amount)}` : 'No unpaid schedules due'}
        </div>
      </div>
    </div>
  );
}
