import React from 'react';

import type { LedgerView } from '../utils/ledgerViewModel';

/**
 * The saved views above a finance list.
 *
 * One row of pills, each a named slice of the same list, each an address. The
 * active view is in the URL, so the pill a reader clicks is the link they can
 * send. That is the whole point: a filter nobody can share is a filter that
 * gets described in a message instead, badly.
 *
 * Counts are computed by the caller against the SAME predicate the view
 * applies, so a pill reading "12" and a list showing 12 rows can never
 * disagree. A pill whose slice is empty stays visible and reads 0: hiding it
 * would make the reader wonder whether the slice exists, and "no expenses are
 * missing a receipt" is a good answer worth showing.
 */

export interface LedgerViewBarProps<Row> {
  views: readonly LedgerView<Row>[];
  activeId: string;
  onSelect: (id: string) => void;
  /** Row count per view id, from the caller's unfiltered rows. */
  counts: Readonly<Record<string, number>>;
  /** Set when the URL named a view that no longer exists. */
  unknownViewId?: string | null;
  /** Accessible label for the group, e.g. "Spending views". */
  label: string;
}

function LedgerViewBar<Row>({
  views,
  activeId,
  onSelect,
  counts,
  unknownViewId,
  label,
}: LedgerViewBarProps<Row>): React.ReactElement {
  return (
    <div data-testid="ledger-view-bar">
      {unknownViewId ? (
        <p
          role="status"
          style={{
            margin: '0 0 0.5rem',
            fontSize: '0.76rem',
            color: 'var(--ml-color-warning, #a6621b)',
          }}
        >
          The link asked for a view called “{unknownViewId}”, which no longer exists. Showing{' '}
          {views[0]?.label ?? 'everything'} instead.
        </p>
      ) : null}

      <div
        role="group"
        aria-label={label}
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}
      >
        {views.map((view) => {
          const active = view.id === activeId;
          const count = counts[view.id] ?? 0;
          return (
            <button
              key={view.id}
              type="button"
              onClick={() => onSelect(view.id)}
              aria-pressed={active}
              aria-label={`${view.label}, ${count} rows`}
              title={view.describe}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.28rem 0.7rem',
                borderRadius: '999px',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: active ? 700 : 500,
                border: `1px solid ${
                  active
                    ? 'var(--ml-workspace-accent, #22c55e)'
                    : 'var(--ml-color-border-subtle, #dce2dd)'
                }`,
                background: active
                  ? 'var(--ml-workspace-accent, #22c55e)'
                  : 'var(--ml-elev-1, transparent)',
                color: active
                  ? 'var(--ml-workspace-accent-ink, #16211c)'
                  : 'var(--ml-color-text-muted, #47554e)',
              }}
            >
              {view.label}
              <span
                aria-hidden="true"
                style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.75, fontWeight: 500 }}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default LedgerViewBar;
