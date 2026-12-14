import { useMemo, useRef, useState } from 'react';
import Checkbox from '@components/ui/Checkbox';
import { PhilActivityCard } from './PhilActivityCard';
import { PhilTurnPanel } from './PhilTurnPanel';
import {
  collapseFragments,
  filterByLabel,
  labelFilters,
  withoutHealthChecks,
} from './philPageActivity';
import type { PhilPageLog } from './usePhilPageData';
import styles from './philPage.module.css';

/** Below this width the panel stacks under the list, so choosing a turn moves focus to it. */
const STACKED_QUERY = '(max-width: 1023px)';

const isStacked = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(STACKED_QUERY).matches;

/**
 * Activity: label filter pills with counts, a switch for automatic health checks
 * (off by default), the turn list, and the chosen turn's panel beside it (below
 * it on narrow screens).
 */
export function PhilActivityTab(props: {
  log: PhilPageLog;
  now: Date;
  selectedId: string | null;
  onSelect: (turnId: string) => void;
}) {
  const { log, now, selectedId, onSelect } = props;
  const [label, setLabel] = useState<string | null>(null);
  const [showChecks, setShowChecks] = useState(false);
  const panelRef = useRef<HTMLElement>(null);

  const visible = useMemo(() => withoutHealthChecks(log.rows, showChecks), [log.rows, showChecks]);
  const filters = useMemo(() => labelFilters(visible), [visible]);
  const activeLabel = label !== null && filters.some((f) => f.label === label) ? label : null;
  const items = useMemo(
    () => collapseFragments(filterByLabel(visible, activeLabel)),
    [visible, activeLabel],
  );
  const selected = log.rows.find((row) => row.id === selectedId) ?? null;

  const choose = (turnId: string) => {
    onSelect(turnId);
    if (isStacked()) panelRef.current?.focus();
  };

  return (
    <>
      {log.readable && log.rows.length > 0 ? (
        <div className={styles.filters} role="group" aria-label="Filter turns by label">
          <button
            type="button"
            className={styles.filterPill}
            aria-pressed={activeLabel === null}
            onClick={() => setLabel(null)}
          >
            All<b>{visible.length}</b>
          </button>
          {filters.map((filter) => (
            <button
              key={filter.label}
              type="button"
              className={styles.filterPill}
              aria-pressed={activeLabel === filter.label}
              onClick={() => setLabel(filter.label)}
            >
              {filter.label}
              <b>{filter.count}</b>
            </button>
          ))}
          <label className={styles.checkLabel}>
            <Checkbox
              checked={showChecks}
              onChange={(event) => setShowChecks(event.target.checked)}
              size={18}
            />
            Show automatic health checks
          </label>
        </div>
      ) : null}
      <div className={styles.split}>
        <div className={styles.splitMain}>
          <PhilActivityCard
            log={log}
            items={items}
            now={now}
            selectedId={selectedId}
            onSelect={choose}
          />
        </div>
        {log.readable ? (
          <div className={styles.splitSide}>
            <PhilTurnPanel ref={panelRef} row={selected} now={now} />
          </div>
        ) : null}
      </div>
    </>
  );
}
