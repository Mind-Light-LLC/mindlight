import styles from '../DiscoveryMap.module.css';
import lens from './worldLens.module.css';
import { WORLD_LENS_OPTIONS } from '../utils/worldLensCatalog';
import type { WorldLensState } from '../hooks/useWorldLens';

/**
 * The WORLD LENS section of the left panel: Off first, then the six lenses,
 * one at a time, in the sidebar's own section and item classes. The line
 * under the list says what the lens is doing (reading, failed, no source).
 */

type Props = Pick<
  WorldLensState,
  'code' | 'option' | 'status' | 'summary' | 'note' | 'select' | 'retry'
>;

function statusLine({ status, option, summary, note, retry }: Props) {
  if (status === 'loading' && option) {
    return <p className={lens.status}>Reading {option.sourceLabel} rows</p>;
  }
  if (status === 'error') {
    return (
      <p className={lens.status} role="alert">
        Could not read the rows.{' '}
        <button type="button" className={lens.statusAction} onClick={retry}>
          Try again
        </button>
      </p>
    );
  }
  if (status === 'no_source' && option) {
    return <p className={lens.status}>{option.definition}</p>;
  }
  if (status === 'ready' && option) {
    if (summary.count === 0) {
      return (
        <p className={lens.status}>No data yet. {note ?? 'The publisher returned no rows.'}</p>
      );
    }
    return (
      <p className={lens.status}>
        {option.sourceLabel}, {summary.latestYear ?? 'No data yet'}. Shaded by country.
      </p>
    );
  }
  return null;
}

export function WorldLensSection(props: Props) {
  const { code, select } = props;
  return (
    <section className={`${styles.menuSection} ${styles.menuSectionOpen}`} aria-label="World Lens">
      <p className={`${styles.menuSectionHeader} ${lens.sectionHeader}`}>World Lens</p>
      <div className={styles.menuSectionContent} role="radiogroup" aria-label="World Lens dataset">
        <button
          type="button"
          role="radio"
          aria-checked={code === null}
          className={`${styles.menuItem} ${code === null ? styles.menuItemActive : ''}`}
          onClick={() => select(null)}
        >
          <span className={`${lens.dot} ${lens.dotOff}`} aria-hidden="true" />
          <span className={styles.menuItemText}>
            <span>Off</span>
          </span>
        </button>
        {WORLD_LENS_OPTIONS.map((option) => {
          const active = code === option.code;
          return (
            <button
              key={option.code}
              type="button"
              role="radio"
              aria-checked={active}
              className={`${styles.menuItem} ${active ? lens.itemActive : ''}`}
              onClick={() => select(option.code)}
            >
              <span className={`${lens.dot} ${active ? lens.dotActive : ''}`} aria-hidden="true" />
              <span className={styles.menuItemText}>
                <span>{option.label}</span>
                {option.sourceLabel ? null : (
                  <span className={styles.menuItemHint}>No global source</span>
                )}
              </span>
            </button>
          );
        })}
        {statusLine(props)}
      </div>
    </section>
  );
}
