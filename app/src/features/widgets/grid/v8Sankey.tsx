/**
 * v8 3-column Sankey money-flow chart primitive (ported from mockup/src/grid/charts.tsx).
 * Pillars scale in, ribbons reveal left to right, then labels fade in (v8Motion.module.css).
 */
import { v8Faces, v8K } from './v8Parts';
import motion from './v8Motion.module.css';

export interface V8Flow {
  src: readonly (readonly [string, number])[];
  mid: readonly (readonly [string, number])[];
  dst: readonly (readonly [string, number])[];
  a: readonly (readonly [number, number, number])[];
  b: readonly (readonly [number, number, number])[];
  colors?: Readonly<Record<string, string>>;
}

interface SankeyNode {
  y: number;
  h: number;
  n: string;
  v: number;
  o: number;
  i: number;
}

const X_STOPS: readonly [number, number][] = [
  [0, 2.4],
  [48.8, 51.2],
  [97.6, 100],
];

export function V8Sankey({ f }: { f: V8Flow }) {
  const gap = 3;
  const cols = [f.src, f.mid, f.dst];
  const sum = (c: readonly (readonly [string, number])[]) =>
    Math.max(
      0.001,
      c.reduce((acc, item) => acc + item[1], 0),
    );
  const scale = Math.min(...cols.map((c) => (100 - gap * Math.max(0, c.length - 1)) / sum(c)));
  const pos: SankeyNode[][] = cols.map((col) => {
    let y = (100 - (sum(col) * scale + gap * Math.max(0, col.length - 1))) / 2;
    return col.map(([n, v]) => {
      const node: SankeyNode = { y, h: v * scale, n, v, o: 0, i: 0 };
      y += node.h + gap;
      return node;
    });
  });
  const q = (n: number) => n.toFixed(2);
  const colorOf = (name: string) => f.colors?.[name] ?? 'var(--wg-s3)';
  const bands: { fill: string; d: string; line: string }[] = [];
  const addBand = (
    from: SankeyNode | undefined,
    to: SankeyNode | undefined,
    x0: number,
    x1: number,
    val: number,
  ) => {
    if (!from || !to || val <= 0) return;
    const t = val * scale;
    const y0 = from.y + from.o;
    const y1 = to.y + to.i;
    const xm = (x0 + x1) / 2;
    from.o += t;
    to.i += t;
    bands.push({
      fill: colorOf(from.n),
      d: `M${x0} ${q(y0)}C${xm} ${q(y0)},${xm} ${q(y1)},${x1} ${q(y1)}L${x1} ${q(y1 + t)}C${xm} ${q(y1 + t)},${xm} ${q(y0 + t)},${x0} ${q(y0 + t)}Z`,
      line: `M${x0} ${q(y0 + t / 2)}C${xm} ${q(y0 + t / 2)},${xm} ${q(y1 + t / 2)},${x1} ${q(y1 + t / 2)}`,
    });
  };
  f.a.forEach(([s, m, v]) =>
    addBand(pos[0]?.[s], pos[1]?.[m], X_STOPS[0]?.[1] ?? 0, X_STOPS[1]?.[0] ?? 0, v),
  );
  f.b.forEach(([m, d, v]) =>
    addBand(pos[1]?.[m], pos[2]?.[d], X_STOPS[1]?.[1] ?? 0, X_STOPS[2]?.[0] ?? 0, v),
  );
  return (
    <div className={`${v8Faces.ch} ${v8Faces.sk}`}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        data-v8-motion="sankey"
      >
        <g className={motion.sankeyRibbons}>
          {bands.map((band, idx) => (
            <g key={idx}>
              <path className={v8Faces.bd} style={{ fill: band.fill }} d={band.d} />
              <path className={v8Faces.st} style={{ stroke: band.fill }} d={band.line} />
            </g>
          ))}
        </g>
        {pos.map((col, ci) =>
          col.map((node) => (
            <rect
              key={`${ci}-${node.n}`}
              className={motion.sankeyPillar}
              x={X_STOPS[ci]?.[0]}
              y={q(node.y)}
              width="2.4"
              height={q(Math.max(1, node.h))}
              style={{ fill: colorOf(node.n) }}
            />
          )),
        )}
      </svg>
      {pos.map((col, ci) =>
        col.map((node) => (
          <span
            key={`lbl-${ci}-${node.n}`}
            className={`${v8Faces.lb} ${motion.sankeyLabel}`}
            data-stencil-bubble=""
            style={{
              top: `${(node.y + node.h / 2).toFixed(1)}%`,
              ...(ci === 2
                ? { right: 'calc(2.4% + 8px)' }
                : { left: `calc(${X_STOPS[ci]?.[1]}% + 8px)` }),
            }}
          >
            {node.n}
            <small>{v8K(node.v)}</small>
          </span>
        )),
      )}
    </div>
  );
}
