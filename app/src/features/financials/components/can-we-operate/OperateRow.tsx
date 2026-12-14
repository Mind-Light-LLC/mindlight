import React from 'react';

/**
 * One label/value line in the "Can we operate" table.
 *
 * Extracted 2026-08-25 (R2): the density collapse pushed the card past the
 * 300-line soft target, and a presentational row is the cleanest thing to move
 * out. `after` carries the ExplainThis provenance affordance so the popover
 * trigger sits with the figure it explains.
 */
const OperateRow = ({
  label,
  value,
  tone,
  after,
}: {
  label: string;
  value: string;
  tone?: string;
  after?: React.ReactNode;
}) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      gap: '1rem',
      padding: '0.42rem 0',
      borderBottom: '1px solid var(--ml-color-border-subtle)',
      fontSize: '0.85rem',
    }}
  >
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        color: 'var(--ml-color-text-muted)',
      }}
    >
      {label}
      {after}
    </span>
    <span
      style={{
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 600,
        color: tone ?? 'var(--ml-color-text-primary)',
      }}
    >
      {value}
    </span>
  </div>
);

export default OperateRow;
