import React from 'react';
import type { MoneyDonutSlice } from './moneyDonutModel';
import { fmtUsdCompact } from './programMoneyModel';

const DonutSvg = ({ slices, ariaLabel }: { slices: MoneyDonutSlice[]; ariaLabel: string }) => {
  let offset = 0;
  return (
    <svg
      viewBox="0 0 42 42"
      role="img"
      aria-label={ariaLabel}
      style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}
    >
      {slices.map((s) => {
        // 1 unit of the 100-unit circumference as the surface gap between slices.
        const dash = Math.max(s.pct - 1, 0.5);
        const el = (
          <circle
            key={s.key}
            cx="21"
            cy="21"
            r="15.915"
            fill="none"
            stroke={s.color}
            strokeWidth="6.5"
            pathLength={100}
            strokeDasharray={`${dash} ${100 - dash}`}
            strokeDashoffset={-offset}
          >
            <title>{`${s.label} · ${fmtUsdCompact(s.amountUsd)} · ${s.pct.toFixed(1)}%`}</title>
          </circle>
        );
        offset += s.pct;
        return el;
      })}
    </svg>
  );
};

const LegendRow = ({ s }: { s: MoneyDonutSlice }) => (
  <div
    title={`${s.label} · ${fmtUsdCompact(s.amountUsd)} · ${s.pct.toFixed(1)}%`}
    style={{
      display: 'grid',
      gridTemplateColumns: '10px 1fr auto',
      gap: '0.55rem',
      alignItems: 'center',
      padding: '0.32rem 0.35rem',
      borderRadius: '8px',
    }}
  >
    <i style={{ width: 10, height: 10, borderRadius: 3, background: s.color }} />
    <span
      style={{
        fontSize: '0.74rem',
        fontWeight: 800,
        color: s.isNeutral
          ? 'var(--ml-color-text-muted, #64748b)'
          : 'var(--ml-color-text-primary, #0f172a)',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {s.label}
      {s.isUnassigned ? (
        <span
          style={{
            display: 'inline-block',
            marginLeft: '0.4rem',
            fontSize: '0.58rem',
            fontWeight: 800,
            color: 'var(--ml-color-warning, #b45309)',
            background: 'color-mix(in srgb, var(--ml-color-warning, #b45309) 10%, transparent)',
            border:
              '1px solid color-mix(in srgb, var(--ml-color-warning, #b45309) 28%, transparent)',
            borderRadius: '999px',
            padding: '0.05rem 0.4rem',
            verticalAlign: '1px',
          }}
        >
          needs tags
        </span>
      ) : s.category ? (
        <span
          style={{
            fontWeight: 700,
            color: 'var(--ml-color-text-muted, #94a3b8)',
            fontSize: '0.62rem',
            marginLeft: '0.4rem',
          }}
        >
          {s.category}
        </span>
      ) : null}
    </span>
    <span
      style={{
        fontSize: '0.74rem',
        fontWeight: 800,
        color: 'var(--ml-color-text-primary, #0f172a)',
        fontVariantNumeric: 'tabular-nums',
        textAlign: 'right',
      }}
    >
      {fmtUsdCompact(s.amountUsd)}
      <span
        style={{
          color: 'var(--ml-color-text-muted, #94a3b8)',
          fontWeight: 700,
          marginLeft: '0.35rem',
          fontSize: '0.64rem',
        }}
      >
        {Math.round(s.pct)}%
      </span>
    </span>
  </div>
);

export { DonutSvg, LegendRow };
