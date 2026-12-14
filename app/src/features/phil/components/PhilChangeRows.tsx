import React from 'react';

/**
 * The "from -> to" rows of a staged edit's approval card.
 *
 * Edge projects a staged edit to an existing record onto a normal card whose
 * `data.change` carries `{ rows: [{ label, from, to }], unchanged?, currentUnreadable? }`
 * (`supabase/functions/_shared/lam/lamChangeCard.ts`). This renders it: the old
 * value struck through, an arrow read aloud as "changes to", and the new value
 * in bold. Meaning never rests on colour: the strike, the arrow, the bold and the
 * spoken label each carry it. When the current value could not be read, only the
 * new value shows and a sentence says so. Static: nothing animates or loops.
 */
export interface PhilChangeRow {
  label: string;
  from: string | null;
  to: string;
}

export interface PhilChangeSet {
  rows: PhilChangeRow[];
  unchanged?: string;
  currentUnreadable?: boolean;
}

const MAX_ROWS = 12;

/** Read `card.data.change` defensively; null when absent or malformed. */
export function readChangeSet(data: Record<string, unknown> | undefined): PhilChangeSet | null {
  const raw = data?.change;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (!Array.isArray(rec.rows)) return null;
  const rows: PhilChangeRow[] = [];
  for (const item of rec.rows.slice(0, MAX_ROWS)) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (typeof row.label !== 'string' || typeof row.to !== 'string') continue;
    rows.push({
      label: row.label,
      from: typeof row.from === 'string' ? row.from : null,
      to: row.to,
    });
  }
  if (rows.length === 0) return null;
  const unchanged = typeof rec.unchanged === 'string' ? rec.unchanged.trim() : '';
  return {
    rows,
    ...(unchanged ? { unchanged } : {}),
    ...(rec.currentUnreadable === true ? { currentUnreadable: true } : {}),
  };
}

const INK = 'var(--ml-color-text-primary, #1c1913)';
const MUTED = 'var(--ml-color-text-muted, #756c54)';
const BORDER = '1px solid rgba(146, 112, 44, 0.22)';

const listStyle: React.CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  border: BORDER,
  borderRadius: 10,
  background: 'var(--ml-color-surface-card, #ffffff)',
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: '0.4rem',
  padding: '0.55rem 0.7rem',
  fontSize: '0.82rem',
  color: INK,
};

const noteStyle: React.CSSProperties = {
  margin: '0.45rem 0 0',
  fontSize: '0.76rem',
  lineHeight: 1.5,
  color: MUTED,
};

export const UNREADABLE_NOTE =
  'Phil could not read the current value, so only the new value is shown.';

/** Renders the change rows of `card.data.change`, or nothing when there are none. */
export function PhilChangeRows({ data }: { data: Record<string, unknown> | undefined }) {
  const change = readChangeSet(data);
  if (!change) return null;
  return (
    <div style={{ padding: '0 1rem 0.7rem' }} data-testid="phil-change-rows">
      <ul style={listStyle} aria-label="What changes">
        {change.rows.map((row, index) => (
          <li
            key={`${row.label}-${index}`}
            data-testid="phil-change-row"
            style={{ ...rowStyle, borderTop: index === 0 ? 'none' : BORDER }}
          >
            <span style={{ fontWeight: 600, color: MUTED, marginRight: '0.2rem' }}>
              {row.label}:
            </span>
            {row.from !== null ? (
              <>
                <s data-testid="phil-change-from" style={{ color: MUTED }}>
                  {row.from}
                </s>
                <span role="img" aria-label="changes to" data-testid="phil-change-arrow">
                  {'→'}
                </span>
              </>
            ) : null}
            <strong data-testid="phil-change-to" style={{ color: INK, fontWeight: 700 }}>
              {row.to}
            </strong>
          </li>
        ))}
      </ul>
      {change.currentUnreadable ? (
        <p style={noteStyle} data-testid="phil-change-unreadable">
          {UNREADABLE_NOTE}
        </p>
      ) : null}
      {change.unchanged ? (
        <p style={noteStyle} data-testid="phil-change-unchanged">
          {change.unchanged}
        </p>
      ) : null}
    </div>
  );
}
