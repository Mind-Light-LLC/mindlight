/**
 * v8 chart primitives ported from the approved Workspace Widget Grids film:
 * smoothed area sparkline, stacked bars + legend, money-flow Sankey, deadline
 * timeline, concentric year rings with pace line, 12-cell runway battery, and
 * compact week/month bars. Each animates on mount through `v8Motion.module.css`.
 */
import { Fragment } from 'react';
import { V8Axis, v8Faces, v8K, v8Vars } from './v8Parts';
import type { V8LegendItem } from './viewFaceModel';
import listStyles from './v8ListParts.module.css';
import motion from './v8Motion.module.css';

function smooth(points: readonly (readonly [number, number])[]): string {
  const first = points[0];
  if (!first) return '';
  let d = `M${first[0].toFixed(2)} ${first[1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const b = points[i] ?? first;
    const a = points[i - 1] ?? b;
    const c = points[i + 1] ?? b;
    const e = points[i + 2] ?? c;
    d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(2)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(2)},${(c[0] - (e[0] - b[0]) / 6).toFixed(2)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(2)},${c[0].toFixed(2)} ${c[1].toFixed(2)}`;
  }
  return d;
}

export function V8Area({
  v,
  ax,
  gd,
}: {
  v: readonly number[];
  ax?: readonly string[];
  gd?: boolean;
}) {
  const safe = v.length >= 2 ? v : [v[0] ?? 0, v[0] ?? 0];
  const lo0 = Math.min(...safe);
  const hi0 = Math.max(...safe);
  const pad = (hi0 - lo0) * 0.22 || 1;
  const lo = lo0 - pad;
  const hi = hi0 + pad;
  const pts = safe.map((y, i): [number, number] => [
    (i / (safe.length - 1)) * 100,
    100 - ((y - lo) / (hi - lo)) * 100,
  ]);
  const d = smooth(pts);
  const last = pts[pts.length - 1] ?? [100, 50];
  const cls = gd
    ? `${v8Faces.ch} ${v8Faces.area} ${v8Faces.areaGd}`
    : `${v8Faces.ch} ${v8Faces.area}`;
  return (
    <>
      <div className={cls}>
        <svg
          className={motion.areaWipe}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          data-v8-motion="area"
        >
          <path className={v8Faces.af} d={`${d} L100 100 L0 100 Z`} />
          <path className={v8Faces.al} d={d} />
        </svg>
        <span
          className={`${v8Faces.dot} ${motion.dotHalo}`}
          style={{ left: `${last[0]}%`, top: `${last[1].toFixed(1)}%` }}
        />
      </div>
      {ax ? <V8Axis a={ax} /> : null}
    </>
  );
}

export interface V8BarData {
  cols: readonly (readonly number[])[];
  slots: number;
  ax: readonly string[];
  channels?: readonly string[];
  sub?: readonly string[];
  prior?: readonly number[];
  totals?: boolean;
}

const SERIES_CLASSES = [v8Faces.k0, v8Faces.k1, v8Faces.k2, v8Faces.k3] as const;

export function V8Bars({ d, ax }: { d: V8BarData; ax?: boolean }) {
  const colSums = d.cols.map((c) => c.reduce((a, b) => a + b, 0));
  const mx = Math.max(...colSums, ...(d.prior ?? []), 0.001);
  const future = Array.from({ length: Math.max(0, d.slots - d.cols.length) }, (_, i) => i);
  const barsCls = d.totals
    ? `${v8Faces.ch} ${v8Faces.bars} ${listStyles.barsWithTotals}`
    : `${v8Faces.ch} ${v8Faces.bars}`;
  const lead = d.prior ? '200ms' : '0ms';
  return (
    <>
      <div className={barsCls} data-v8-motion="bars">
        {d.cols.map((col, idx) => {
          const total = colSums[idx] ?? 0;
          const colVars = v8Vars({ '--col-idx': idx, '--bar-lead': lead });
          const totalTag = d.totals ? (
            <span className={listStyles.bcTotal} data-stencil-bubble="">
              {Math.round(total)}
            </span>
          ) : null;
          const bars = col.map((val, k) =>
            val > 0 ? (
              <b
                key={k}
                className={`${SERIES_CLASSES[k % SERIES_CLASSES.length]} ${motion.barSeg}`}
                style={{ height: `${((val / mx) * 100).toFixed(1)}%` }}
              />
            ) : null,
          );
          if (d.prior) {
            const priorVal = d.prior[idx] ?? 0;
            return (
              <div key={idx} className={listStyles.bcPair}>
                {totalTag}
                <span
                  className={`${listStyles.bcPrior} ${motion.priorRise}`}
                  style={{ ...colVars, height: `${((priorVal / mx) * 100).toFixed(1)}%` }}
                  aria-hidden="true"
                />
                <div className={`${listStyles.bcCurr} ${motion.barCol}`} style={colVars}>
                  {bars}
                </div>
              </div>
            );
          }
          return (
            <div key={idx} className={`${v8Faces.bc} ${motion.barCol}`} style={colVars}>
              {totalTag}
              {bars}
            </div>
          );
        })}
        {future.map((idx) => (
          <div key={`f-${idx}`} className={`${v8Faces.bc} ${v8Faces.bcFut}`} />
        ))}
      </div>
      {ax ? (
        d.sub ? (
          <div className={listStyles.axSubRow}>
            {d.ax.map((label, idx) => (
              <span key={`${label}-${idx}`} className={listStyles.axSubCol}>
                <span>{label}</span>
                {d.sub?.[idx] ? <span className={listStyles.axSub}>{d.sub[idx]}</span> : null}
              </span>
            ))}
          </div>
        ) : (
          <V8Axis a={d.ax} ev={d.ax.length > 2} />
        )
      ) : null}
    </>
  );
}

const SWATCH_CLASS: Record<NonNullable<V8LegendItem['swatch']>, string> = {
  k0: v8Faces.k0,
  k1: v8Faces.k1,
  k2: v8Faces.k2,
  k3: v8Faces.k3,
  ghost: listStyles.swatchGhost,
  future: listStyles.swatchFuture,
};

export function V8Legend({
  d,
  channels = ['Grants', 'People', 'Events', 'Earned'],
  items,
}: {
  d: V8BarData;
  channels?: readonly string[];
  items?: readonly V8LegendItem[];
}) {
  if (items) {
    return (
      <div className={v8Faces.lg}>
        {items.map((item, idx) => (
          <span key={`${item.label}-${idx}`} data-stencil-bubble="">
            {item.swatch ? <i className={SWATCH_CLASS[item.swatch]} /> : null}
            {item.label}
            {item.value ? (
              <>
                {' '}
                <b>{item.value}</b>
              </>
            ) : null}
          </span>
        ))}
      </div>
    );
  }
  const names = d.channels ?? channels;
  return (
    <div className={v8Faces.lg}>
      {names.map((name, k) => {
        const sum = d.cols.reduce((acc, col) => acc + (col[k] ?? 0), 0);
        return (
          <span key={name} data-stencil-bubble="">
            <i className={SERIES_CLASSES[k % SERIES_CLASSES.length]} />
            {name} <b>{sum ? v8K(sum) : 'none'}</b>
          </span>
        );
      })}
    </div>
  );
}

export { V8Sankey } from './v8Sankey';
export type { V8Flow } from './v8Sankey';

export type V8DueKind = 'app' | 'report';

export function V8Timeline({
  items,
  horizonDays = 70,
  axis = ['Today', '5 weeks', '10 weeks'],
}: {
  items: readonly (readonly [string, string, V8DueKind, number])[];
  horizonDays?: number;
  axis?: readonly string[];
}) {
  return (
    <>
      <div className={v8Faces.tl}>
        <b className={v8Faces.now} />
        {items.map(([shortLabel, id, kind, days], idx) => {
          const pct = Math.max(4, Math.min(96, (days / Math.max(1, horizonDays)) * 100));
          const x = `${pct.toFixed(1)}%`;
          return (
            <Fragment key={id}>
              <i
                className={kind === 'report' ? `${v8Faces.tlDot} ${v8Faces.tlRp}` : v8Faces.tlDot}
                style={{ left: x }}
              />
              <span
                className={`${v8Faces.tlLabel} ${idx % 2 ? v8Faces.tlDn : v8Faces.tlUp}`}
                style={{ left: x }}
              >
                {shortLabel}
              </span>
            </Fragment>
          );
        })}
      </div>
      <V8Axis a={axis} />
    </>
  );
}

export function V8YearRings({
  rings,
  pace,
}: {
  rings: readonly (readonly [string, number, string])[];
  pace?: number;
}) {
  const angle = pace !== undefined ? ((pace * 360 - 90) * Math.PI) / 180 : null;
  const px = (r: number) => (50 + r * Math.cos(angle ?? 0)).toFixed(1);
  const py = (r: number) => (50 + r * Math.sin(angle ?? 0)).toFixed(1);
  return (
    <div className={v8Faces.ringz}>
      <svg viewBox="0 0 100 100" aria-hidden="true" data-v8-motion="rings">
        {rings.map(([label, pct, stroke], idx) => {
          const rad = 42 - idx * 11;
          return (
            <g key={label}>
              <circle className={v8Faces.q0} cx="50" cy="50" r={rad} />
              <circle
                className={`${v8Faces.q1} ${motion.ringSweep}`}
                cx="50"
                cy="50"
                r={rad}
                pathLength={100}
                transform="rotate(-90 50 50)"
                style={{
                  ...v8Vars({ '--v': Math.max(0, Math.min(100, pct)), '--ring-idx': idx }),
                  stroke,
                }}
              />
            </g>
          );
        })}
        {angle !== null ? (
          <line
            className={`${v8Faces.pcl} ${motion.paceFade}`}
            style={v8Vars({ '--ring-count': rings.length })}
            x1={px(13)}
            y1={py(13)}
            x2={px(48)}
            y2={py(48)}
          />
        ) : null}
      </svg>
    </div>
  );
}

export { V8Battery, V8WeekBars } from './v8SmallCharts';
