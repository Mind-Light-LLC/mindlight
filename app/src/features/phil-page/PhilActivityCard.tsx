import { useState } from 'react';
import { Activity, ChevronDown, ChevronRight } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { CardHead } from './PhilPageCards';
import { fragmentRunSummary, type ActivityItem, type ActivityRow } from './philPageActivity';
import { clip, formatWhen } from './philPageModel';
import type { PhilPageLog } from './usePhilPageData';
import styles from './philPage.module.css';

interface RowProps {
  row: ActivityRow;
  now: Date;
  selected: boolean;
  onSelect: (turnId: string) => void;
}

function TurnRow({ row, now, selected, onSelect }: RowProps) {
  return (
    <li>
      <button
        type="button"
        className={styles.rowBtn}
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(row.id)}
        data-turn-id={row.id}
      >
        <span className={styles.tnum}>{formatWhen(row.createdAt, now)}</span>
        <span>{row.who}</span>
        <span className={styles.rowText}>
          <b>{row.asked}</b>
          <small>Phil: {row.reply ? clip(row.reply, 110) : 'no reply recorded'}</small>
        </span>
        <span className={styles.chip} data-tone={row.result.tone}>
          {row.result.label}
        </span>
        <ChevronRight size={16} aria-hidden="true" className={styles.chevron} />
      </button>
    </li>
  );
}

function FragmentGroup(props: {
  rows: ActivityRow[];
  now: Date;
  selectedId: string | null;
  onSelect: (turnId: string) => void;
}) {
  const { rows, now, selectedId, onSelect } = props;
  const [open, setOpen] = useState(() => rows.some((row) => row.id === selectedId));
  const summary = fragmentRunSummary(rows, now);
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <li>
      <button
        type="button"
        className={styles.groupBtn}
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        <span>
          <b>{summary.title}</b> {summary.detail}
        </span>
        <Icon size={16} aria-hidden="true" className={styles.chevron} />
      </button>
      {open ? (
        <ul className={`${styles.rows} ${styles.groupRows}`}>
          {rows.map((row) => (
            <TurnRow
              key={row.id}
              row={row}
              now={now}
              selected={row.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * The turn log, newest first, each turn a button that opens it in the turn
 * panel. A run of voice fragments is one expandable row. A viewer the read
 * policy hands nothing is told who can see it, never shown an empty log, and a
 * failed read is an error, never "no turns" (DR-006).
 */
export function PhilActivityCard(props: {
  log: PhilPageLog;
  items: readonly ActivityItem[];
  now: Date;
  selectedId: string | null;
  onSelect: (turnId: string) => void;
}) {
  const { log, items, now, selectedId, onSelect } = props;
  return (
    <section
      className={styles.card}
      aria-labelledby="phil-page-activity"
      data-testid="phil-activity"
    >
      <CardHead
        id="phil-page-activity"
        icon={Activity}
        title="Activity"
        aside="Select a turn to read Phil's reply"
      />
      {!log.readable ? (
        <p className={styles.note}>
          The turn log is open to workspace owners and admins. Ask one of them to check it here.
        </p>
      ) : log.loading ? (
        <SurfaceState state="loading" shape="rows" lines={4} label="Loading Phil's turn log" />
      ) : log.error && log.rows.length === 0 ? (
        <SurfaceState
          state="error"
          surface="light"
          message="Phil's turn log did not load."
          retry={log.retry}
        />
      ) : log.rows.length === 0 ? (
        <p className={styles.note}>
          No turns in the log yet. Each question Phil answers is listed here as it happens.
        </p>
      ) : (
        <>
          {items.length === 0 ? (
            <p className={styles.note}>No loaded turn carries this label.</p>
          ) : (
            <ul className={styles.rows} aria-label="Phil's turns, newest first">
              {items.map((item) =>
                item.type === 'turn' ? (
                  <TurnRow
                    key={item.row.id}
                    row={item.row}
                    now={now}
                    selected={item.row.id === selectedId}
                    onSelect={onSelect}
                  />
                ) : (
                  <FragmentGroup
                    key={item.key}
                    rows={item.rows}
                    now={now}
                    selectedId={selectedId}
                    onSelect={onSelect}
                  />
                ),
              )}
            </ul>
          )}
          {log.error ? (
            <p className={styles.note} role="alert">
              The next turns did not load. Try again in a moment.
            </p>
          ) : null}
          {log.hasMore ? (
            <button
              type="button"
              className={styles.more}
              onClick={log.loadMore}
              disabled={log.loadingMore}
            >
              {log.loadingMore ? 'Loading more turns' : 'Show more turns'}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
