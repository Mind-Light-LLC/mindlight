import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEscapeToClose, useOverlayStack } from '@/components/ui/modal/useModalContract';
import type { WorldLensPlaceState } from '../hooks/useWorldLensPlace';
import type { WorldLensCode } from '../utils/worldLensCatalog';
import type { AskResponder } from '../utils/worldLensAsk';
import { getDiscoveryCategoryTag } from '../utils/categoryTag';
import styles from './worldLensPlaceSheet.module.css';

/**
 * A place opened from the shaded globe, in the left panel's place: Back to
 * filters, the name with its subregion, six indicator tiles (dashed "No data
 * yet" when the verb has no row), what is being done here (Mind Light
 * organizations, declared areas first, then the public-records row), the
 * gap sentence, and Follow and Compare. Population is not published by any
 * verb, so it reads "No data yet" rather than a number.
 */
type Props = {
  state: WorldLensPlaceState;
  activeCode: WorldLensCode | null;
  onBack: () => void;
  onRetry: () => void;
  onToggleFollow: () => void;
  onCompare: () => void;
  onSelectResponder: (id: string) => void;
};

const MAX_ROWS = 3;

function OrgRow({ org, onSelect }: { org: AskResponder; onSelect: (id: string) => void }) {
  return (
    <li className={styles.row}>
      <span className={styles.tag} aria-hidden="true">
        {getDiscoveryCategoryTag(org.category)}
      </span>
      <button type="button" className={styles.rowMain} onClick={() => onSelect(org.id)}>
        <span className={styles.rowName}>{org.name}</span>
        <span className={styles.rowMeta}>
          {org.basis === 'declared' ? 'Declared this area' : org.place || 'Located here'}
        </span>
      </button>
      <button type="button" className={styles.give} onClick={() => onSelect(org.id)}>
        Give
      </button>
    </li>
  );
}

export function WorldLensPlaceSheet({
  state,
  activeCode,
  onBack,
  onRetry,
  onToggleFollow,
  onCompare,
  onSelectResponder,
}: Props) {
  const { place, report } = state;
  // Not a modal: it stands where the filter panel stands, with no scrim. It
  // joins the overlay stack so Escape returns to the filters in order.
  const overlayId = useOverlayStack(place !== null, 1);
  useEscapeToClose(place !== null, overlayId, onBack, place !== null);
  if (!place) return null;
  const compareTiles = new Map((state.compare?.tiles ?? []).map((t) => [t.code, t]));
  const more = Math.max(0, (report?.orgs.length ?? 0) - MAX_ROWS);
  return (
    <aside
      className={styles.sheet}
      aria-label={`${place.name}: the numbers and who is working there`}
    >
      <div className={styles.top}>
        <button type="button" className={styles.back} onClick={onBack}>
          <ChevronLeft size={12} aria-hidden="true" />
          Back to filters
        </button>
        <span className={styles.lensTag}>World Lens</span>
      </div>
      <h2 className={styles.name}>
        {place.name}
        <span className={styles.nameMeta}>
          {[place.region, 'population: No data yet'].filter(Boolean).join(' · ')}
        </span>
      </h2>
      {state.status === 'loading' ? (
        <div className={styles.skeleton} role="status" aria-label="Reading the World Lens">
          <span />
          <span />
          <span />
          <span />
        </div>
      ) : null}
      {state.status === 'error' ? (
        <p className={styles.error} role="alert">
          {state.error}{' '}
          <button type="button" className={styles.link} onClick={onRetry}>
            Try again
          </button>
        </p>
      ) : null}
      {report ? (
        <>
          <ul className={styles.tiles} aria-label="Indicators">
            {report.tiles.map((t) => {
              const other = compareTiles.get(t.code);
              return (
                <li
                  key={t.code}
                  className={`${styles.tile} ${t.value === null ? styles.tileGap : ''} ${t.code === activeCode ? styles.tileActive : ''}`}
                >
                  <span className={styles.tileValue}>
                    {t.value ?? 'No data yet'}
                    {state.compare ? (
                      <span className={styles.tileCompare}>
                        {' '}
                        · {state.compare.place.name} {other?.value ?? 'No data yet'}
                      </span>
                    ) : null}
                  </span>
                  <span className={styles.tileLabel}>
                    {t.label}
                    <br />
                    {t.note}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className={styles.readLine}>
            Every number traces to its source row; a gap is named, never filled.
          </p>
          <div className={styles.section}>
            <div className={styles.sectionHead}>
              <span className={styles.eyebrow}>What is being done here</span>
              <span className={styles.count}>
                {report.orgs.length === 0
                  ? 'Nobody listed yet'
                  : `${report.orgs.length} on Mind Light`}
              </span>
            </div>
            {report.orgs.length > 0 ? (
              <ul className={styles.list}>
                {report.orgs.slice(0, MAX_ROWS).map((o) => (
                  <OrgRow key={o.id} org={o} onSelect={onSelectResponder} />
                ))}
                {more > 0 ? (
                  <li className={`${styles.row} ${styles.rowMore}`}>
                    <span className={styles.rowName}>
                      {more} more on Mind Light in {place.name}
                    </span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </li>
                ) : null}
              </ul>
            ) : null}
            <p className={styles.publicRow}>
              <span className={styles.publicMark} aria-hidden="true">
                ?
              </span>
              <span>
                <span className={styles.rowName}>Public records not read yet</span>
                <br />
                UN OCHA 3W and IATI are not read in this build.
              </span>
            </p>
            <p className={styles.gap}>{report.gapSentence}</p>
          </div>
        </>
      ) : null}
      <div className={styles.foot}>
        <button
          type="button"
          className={styles.follow}
          aria-pressed={state.followed}
          onClick={onToggleFollow}
        >
          {state.followed ? `Following ${place.name}` : `Follow ${place.name}`}
        </button>
        <button
          type="button"
          className={styles.compare}
          aria-pressed={state.comparing}
          onClick={onCompare}
        >
          {state.comparing
            ? 'Click another country'
            : state.compare
              ? `Compared with ${state.compare.place.name}`
              : 'Compare'}
        </button>
      </div>
      <p className={styles.footNote}>Following is remembered in this browser only.</p>
    </aside>
  );
}
