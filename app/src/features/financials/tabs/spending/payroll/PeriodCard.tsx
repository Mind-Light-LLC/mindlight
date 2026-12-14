import React from 'react';
import { Pencil } from 'lucide-react';
import { colors } from '@styles/tokens';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import {
  describeGroupPrograms,
  formatUsd,
  parseEmployeeRef,
  type PayrollPeriodGroup,
} from './payrollPeriodModel';

export interface PeriodCardProps {
  group: PayrollPeriodGroup;
  programNames: Record<string, string>;
  onEdit: (group: PayrollPeriodGroup) => void;
}

export function PeriodCard({ group, programNames, onEdit }: PeriodCardProps) {
  const parsed = parseEmployeeRef(group.employee_ref);
  const { programPills, supportPills } = describeGroupPrograms(group, programNames);
  const title = parsed.displayName ?? `${group.period_start} to ${group.period_end}`;
  const subtitle = parsed.displayName ? parsed.roleLabel : 'All staff / period total';

  return (
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
        borderRadius: 18,
        padding: '1rem 1.25rem',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ flex: 1, minWidth: 200 }}>
        <div
          style={{
            fontSize: '0.95rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary)',
          }}
        >
          {title}
        </div>
        {subtitle ? (
          <div
            style={{
              marginTop: 2,
              fontSize: '0.76rem',
              color: 'var(--ml-color-text-muted)',
            }}
          >
            {subtitle}
          </div>
        ) : null}
        {programPills.length > 0 || supportPills.length > 0 ? (
          <div
            style={{
              marginTop: 8,
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.4rem',
            }}
          >
            {programPills.map((pill) => (
              <span
                key={pill}
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.22rem 0.58rem',
                  borderRadius: 999,
                  background: `color-mix(in srgb, ${FINANCIAL_TAB_ACCENT} 13%, transparent)`,
                  color: FINANCIAL_TAB_ACCENT,
                }}
              >
                {pill}
              </span>
            ))}
            {supportPills.map((pill) => (
              <span
                key={pill}
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  padding: '0.22rem 0.58rem',
                  borderRadius: 999,
                  background: 'var(--ml-color-surface-muted, rgba(0,0,0,0.05))',
                  color: 'var(--ml-color-text-muted)',
                }}
              >
                {pill}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginLeft: 'auto' }}>
        <span
          style={{
            fontSize: '1.08rem',
            fontWeight: 800,
            fontVariantNumeric: 'tabular-nums',
            color: 'var(--ml-color-text-primary)',
          }}
        >
          {formatUsd(group.totalGross)}
        </span>
        {!group.isComplete ? (
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '0.25rem 0.55rem',
              borderRadius: 999,
              background: 'rgba(245,158,11,0.14)',
              color: colors.warningDark,
            }}
          >
            {`${group.totalPct}% · incomplete`}
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => onEdit(group)}
          aria-label={
            parsed.displayName ? `Edit ${parsed.displayName}` : 'Edit payroll period'
          }
          style={{
            border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            borderRadius: 10,
            padding: '0.42rem 0.55rem',
            cursor: 'pointer',
            color: 'var(--ml-color-text-secondary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Pencil size={14} />
        </button>
      </div>
    </div>
  );
}
