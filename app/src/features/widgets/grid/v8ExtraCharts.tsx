/**
 * Additional v8 visual marks for custom Phil cards: multi-lane Gantt schedule,
 * concentric ring/donut breakdown with legend, and stage conversion funnel. Gantt capsules
 * grow from their start; a capsule under 34% wide carries its amount on the track outside.
 */
import { V8YearRings } from './v8Charts';
import { outsideBarLabel } from './v8BarLabels';
import { V8Axis, v8Vars } from './v8Parts';
import type { GanttLaneDatum } from './viewEvaluator';
import type { V8DonutPaceRow } from './viewFaceModel';
import styles from './v8ViewCard.module.css';
import listStyles from './v8ListParts.module.css';
import motion from './v8Motion.module.css';

const RING_STROKES = ['var(--wg-accent-ink)', 'var(--wg-ink)', 'var(--wg-muted)'] as const;

export function V8Gantt({
  lanes,
  axis,
  todayPct,
}: {
  lanes: readonly GanttLaneDatum[];
  axis: readonly [string, string, string];
  todayPct?: number;
}) {
  return (
    <div className={styles.ganttWrap} data-testid="v8-gantt">
      <div className={styles.ganttBoard}>
        {todayPct !== undefined ? (
          <span
            className={`${styles.ganttToday} ${motion.todayDrop}`}
            style={{ left: `${Math.max(4, Math.min(96, todayPct))}%` }}
            aria-hidden="true"
          />
        ) : null}
        {lanes.map((l, idx) => {
          const outside = outsideBarLabel(l.startPct, l.widthPct);
          const laneVars = v8Vars({ '--lane-idx': idx });
          return (
            <div key={l.id} className={styles.ganttRow}>
              <div className={styles.ganttMeta}>
                <strong className={styles.ganttLabel}>{l.label}</strong>
                <span
                  className={
                    l.warn ? `${styles.ganttSub} ${listStyles.ganttSubWarn}` : styles.ganttSub
                  }
                >
                  {l.sublabel}
                </span>
              </div>
              <div className={styles.ganttTrack}>
                <span
                  className={`${styles.ganttBar} ${styles[l.tone] ?? styles.s1} ${motion.ganttBarExact} ${motion.ganttGrow}`}
                  style={{ ...laneVars, left: `${l.startPct}%`, width: `${l.widthPct}%` }}
                  data-label-placement={outside ? `outside-${outside.side}` : 'inside'}
                >
                  {outside ? null : (
                    <span
                      className={`${styles.ganttAmt} ${motion.ganttAmtInside} ${motion.labelFade}`}
                      style={laneVars}
                      data-stencil-bubble=""
                    >
                      {l.amountLabel}
                    </span>
                  )}
                </span>
                {outside ? (
                  <span
                    className={`${motion.ganttAmtOutside} ${motion.labelFade}`}
                    style={{ ...laneVars, ...outside.style }}
                    data-testid="v8-gantt-outside-label"
                    data-stencil-bubble=""
                  >
                    {l.amountLabel}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <V8Axis a={axis} />
    </div>
  );
}

export function V8Donut({
  rings,
  pace,
  paceRow,
}: {
  rings: readonly { label: string; pct: number; valueLabel: string; ofLabel?: string }[];
  pace?: number;
  paceRow?: V8DonutPaceRow;
}) {
  return (
    <div className={styles.donutWrap} data-testid="v8-donut">
      <V8YearRings
        rings={rings.map(
          (r, i) => [r.label, r.pct, RING_STROKES[i % 3] ?? RING_STROKES[0]] as const,
        )}
        pace={pace}
      />
      <div className={styles.donutLegend}>
        {rings.map((r) => (
          <div key={r.label} className={styles.donutLegendRow} data-stencil-bubble="">
            <span>{r.label}</span>
            {r.ofLabel ? (
              <span className={listStyles.donutValueGroup}>
                <strong>{r.valueLabel}</strong>
                <span className={listStyles.donutOf}>{r.ofLabel}</span>
              </span>
            ) : (
              <strong>{r.valueLabel}</strong>
            )}
          </div>
        ))}
        {paceRow ? (
          <div className={listStyles.donutPaceRow}>
            <span className={listStyles.donutPaceLabel}>
              <i className={listStyles.donutPaceDash} aria-hidden="true" />
              {paceRow.label}
            </span>
            <span className={listStyles.donutPaceVal}>
              {paceRow.value}
              {paceRow.note ? <span className={listStyles.donutOf}>{paceRow.note}</span> : null}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function V8Funnel({
  stages,
}: {
  stages: readonly { label: string; count: number; amountLabel: string; pct: number }[];
}) {
  return (
    <div className={styles.funnelWrap} data-testid="v8-funnel">
      {stages.map((s) => (
        <div key={s.label} className={styles.funnelRow}>
          <div className={styles.funnelHead}>
            <strong>{s.label}</strong>
            <span>
              {s.count} · {s.amountLabel}
            </span>
          </div>
          <div className={styles.funnelTrack}>
            <span className={styles.funnelFill} style={{ width: `${s.pct}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
