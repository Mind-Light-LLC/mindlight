import { Lock } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { FiscalPeriod } from '@api';
import { ACCENT } from './styles';
export type { FiscalPeriod } from '@api';

export const periodButtonStyle: CSSProperties = {
  border: '1px solid var(--ml-color-border-subtle, #d8dedb)',
  borderRadius: '8px',
  background: 'var(--ml-color-bg-surface, #fff)',
  color: 'var(--ml-color-text-primary, #202c26)',
  padding: '0.55rem 0.8rem',
  minHeight: 44,
  fontFamily: 'inherit',
  fontSize: '0.8rem',
  fontWeight: 600,
  cursor: 'pointer',
};

type Props = {
  periods: FiscalPeriod[];
  activeId: string | null;
  onSelect: (id: string) => void;
};

export default function PeriodPicker({ periods, activeId, onSelect }: Props) {
  return (
    <div>
      <div
        style={{
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.09em',
          textTransform: 'uppercase',
          color: 'var(--ml-color-text-muted, #888)',
          marginBottom: '0.55rem',
        }}
      >
        Accounting period
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {periods.map((p) => {
          const active = p.id === activeId;
          const label = `${p.period_start} to ${p.period_end}`;
          const range =
            p.period_start && p.period_end
              ? `${p.period_start.slice(0, 10)} → ${p.period_end.slice(0, 10)}`
              : null;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p.id)}
              aria-pressed={active}
              title={range ?? undefined}
              style={{
                ...periodButtonStyle,
                fontFamily: 'inherit',
                fontSize: '0.8rem',
                fontWeight: 700,
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                cursor: 'pointer',
                border: `1px solid ${active ? ACCENT : 'rgba(0,0,0,0.1)'}`,
                background: active ? `${ACCENT}14` : 'transparent',
                color: active ? '#059669' : 'var(--ml-color-text-muted, #666)',
              }}
            >
              {label}
              {p.status !== 'draft' && (
                <Lock size={11} style={{ marginLeft: 5, verticalAlign: -1 }} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
