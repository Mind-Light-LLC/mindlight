import { X } from 'lucide-react';
import lens from './worldLens.module.css';
import { worldLensRampStops } from '../utils/worldLensRamp';
import type { WorldLensState } from '../hooks/useWorldLens';

/**
 * The legend chip, top right under Sign in: eyebrow and close, the lens name,
 * the ramp bar with its steps, the hatch row with the no-data count, and the
 * source, series code, year and read time. A lens with no publisher says so.
 */

type Props = Pick<WorldLensState, 'option' | 'status' | 'summary'> & {
  /** Shown countries with no reading; null until the tiles are counted. */
  noDataCount: number | null;
  onClose: () => void;
};

const READ_AT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

function readAtLabel(iso: string | null): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return `Read ${READ_AT.format(at)} UTC`;
}

function noDataLabel(count: number | null, status: string): string {
  if (status !== 'ready' || count === null) return 'No data: hatched';
  return count === 1 ? 'No data for 1 country' : `No data for ${count} countries`;
}

export function WorldLensLegend({ option, status, summary, noDataCount, onClose }: Props) {
  if (!option) return null;
  const hasSource = option.seriesCode !== null;
  const readAt = readAtLabel(summary.readAt);
  const stops = worldLensRampStops(option);
  return (
    <aside
      className={`${lens.legend} discoveryGlassPanel`}
      aria-label={`World Lens: ${option.label}`}
    >
      <header className={lens.legendHead}>
        <span className={lens.eyebrow}>World Lens</span>
        <button
          type="button"
          className={lens.legendClose}
          onClick={onClose}
          aria-label="Turn the lens off"
        >
          <X size={11} aria-hidden="true" />
        </button>
      </header>
      <h2 className={lens.legendTitle}>{option.label}</h2>

      {hasSource ? (
        <>
          <div
            className={lens.rampBar}
            style={{
              background: `linear-gradient(90deg, ${stops[0].color}, ${stops[1].color} 35%, ${stops[2].color} 65%, ${stops[3].color})`,
            }}
            aria-hidden="true"
          />
          <ol className={lens.rampLabels} aria-label="Shading scale">
            {stops.map((stop) => (
              <li key={stop.label}>{stop.label}</li>
            ))}
          </ol>
          <p className={lens.noData}>
            <span className={lens.hatchSwatch} aria-hidden="true" />
            {noDataLabel(noDataCount, status)}
          </p>
          <p className={lens.source}>
            {option.sourceUrl ? (
              <a href={option.sourceUrl} target="_blank" rel="noopener noreferrer">
                {option.sourceLabel}
              </a>
            ) : (
              option.sourceLabel
            )}
            , <code className={lens.seriesCode}>{option.seriesCode}</code>,{' '}
            {summary.latestYear ?? 'No data yet'}.{readAt ? ` ${readAt}.` : ''}
            {option.invertPercent ? ' Shown as 100 minus the published literacy rate.' : ''}
          </p>
        </>
      ) : (
        <p className={lens.source}>{option.definition}</p>
      )}
    </aside>
  );
}
