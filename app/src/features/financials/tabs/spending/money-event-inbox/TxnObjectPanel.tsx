import React from 'react';
import { ChevronRight } from 'lucide-react';

import { buildTxnHistory, buildTxnPath, type TxnObjectLike } from '../../../utils/txnObjectModel';

/**
 * One money event, explained: the path it took and what has happened to it.
 *
 * The inbox row already lets a person CODE a transaction. What it never showed
 * was the thing a director asks the moment a number is questioned in a meeting:
 * where did this come from, what is it allowed to pay for, and who has touched
 * it. Both answers are already in the row's own columns; nothing here reads
 * anything new.
 *
 * Two rules carried from the model, visible in the markup:
 *
 * A path step with no value renders as a DASHED chip carrying the question, not
 * as a blank and not as a guess. The gap is the point.
 *
 * The history never renders an actor id. `approved_by` holds a uuid, and with
 * no profile join the honest line is "by someone on the team" rather than a
 * string nobody recognises or, worse, a name we inferred.
 */

export interface TxnObjectPanelProps {
  txn: TxnObjectLike;
  /** Resolves a program id to its name. Absent means no lookup was available. */
  programName?: (id: string) => string | null;
}

const timeOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime())
    ? d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';
};

const TxnObjectPanel = ({ txn, programName }: TxnObjectPanelProps): React.ReactElement => {
  const path = React.useMemo(() => buildTxnPath(txn, programName), [txn, programName]);
  const history = React.useMemo(() => buildTxnHistory(txn), [txn]);

  return (
    <div
      data-testid="txn-object-panel"
      style={{ display: 'grid', gap: '0.9rem', paddingTop: '0.75rem' }}
    >
      <section aria-label="Where this money came from and what it paid for">
        <h4
          style={{
            margin: '0 0 0.4rem',
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-muted, #55635d)',
          }}
        >
          Path
        </h4>
        <ol
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.3rem',
          }}
        >
          {path.map((s, i) => (
            <li key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span
                title={`${s.label}: ${s.value ?? s.open ?? ''}`}
                style={{
                  padding: '0.15rem 0.5rem',
                  borderRadius: 4,
                  fontSize: '0.72rem',
                  fontWeight: s.value ? 600 : 500,
                  border: s.value
                    ? '1px solid var(--ml-color-border-subtle, #dce2dd)'
                    : '1px dashed var(--ml-color-warning, #a6621b)',
                  background: s.value ? 'var(--ml-elev-1, transparent)' : 'transparent',
                  color: s.value
                    ? 'var(--ml-color-text-primary, #16211c)'
                    : 'var(--ml-color-warning, #a6621b)',
                }}
              >
                {s.value ?? s.open}
              </span>
              {i < path.length - 1 ? (
                <ChevronRight
                  size={12}
                  aria-hidden="true"
                  style={{ color: 'var(--ml-color-text-muted, #55635d)' }}
                />
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="What has happened to this transaction">
        <h4
          style={{
            margin: '0 0 0.4rem',
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-muted, #55635d)',
          }}
        >
          History
        </h4>
        {history.length === 0 ? (
          <p
            style={{ margin: 0, fontSize: '0.76rem', color: 'var(--ml-color-text-muted, #55635d)' }}
          >
            Nothing is recorded about when this arrived or who has touched it.
          </p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: '0.76rem' }}>
            {history.map((e) => (
              <li
                key={`${e.kind}-${e.at}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0,1fr) auto',
                  gap: '0.6rem',
                  padding: '0.25rem 0',
                  color: 'var(--ml-color-text-muted, #55635d)',
                }}
              >
                <span>
                  {e.statement}
                  {e.actorUnresolved ? ' by someone on the team' : ''}
                </span>
                <time
                  dateTime={e.at}
                  style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                >
                  {timeOf(e.at)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default TxnObjectPanel;
