/**
 * chart: a headline and one chart, drawn with today's V8 mark for each kind so a card
 * keeps its look when it moves onto the stencil: bars, area, spark, donut rings, meters,
 * a share strip, Sankey flow and Gantt lanes. Axis labels and legends are drawn here at
 * the type floor. A legend or meter row that stands for a slice opens the pop-up at it.
 */
import type { ReactNode } from 'react';
import { V8Area, V8Bars, V8Sankey, V8YearRings } from '../v8Charts';
import { V8Gantt } from '../v8ExtraCharts';
import { V8Meters, V8Strip } from '../v8Parts';
import { rowCapacity } from './stencilLayout';
import {
  StencilButton,
  StencilHeadline,
  StencilLine,
  StencilShell,
  StencilZero,
} from './stencilParts';
import type {
  ChartModel,
  ChartPlot,
  ChartSlice,
  StencilOpen,
  StencilProps,
  StencilView,
} from './stencilTypes';
import faces from './stencilFaces.module.css';

/** The series colours the V8 bars use, in order; strips and swatches follow them. */
export const SERIES_COLORS = [
  'var(--wg-s1)',
  'var(--wg-s3)',
  'var(--wg-s4)',
  'var(--wg-s5)',
  'var(--wg-s2)',
] as const;
const RING_COLORS = ['var(--wg-accent-ink)', 'var(--wg-ink)', 'var(--wg-muted)'] as const;
/** The Gantt board's padding (8), its axis (18) and the axis gap (8), less a lane's gap (8). */
const GANTT_AXIS = 26;

/**
 * Whether a plot can be drawn at this size. A flow's labels need two rows and two columns,
 * since its middle and right labels share one gap. Lanes and meters need more than a 1x1
 * card, whose headline can take two lines when its chip wraps. Where a plot does not fit,
 * the headline speaks alone.
 */
function plotFits(variant: ChartPlot['variant'], view: StencilView): boolean {
  if (variant === 'gantt' || variant === 'meters') return view.sizeClass !== '1x1';
  return true;
}

/** Whether a plot has anything to draw. A plot of zeros says its zero line instead. */
export function plotHasData(plot: ChartPlot): boolean {
  switch (plot.variant) {
    case 'bars':
      return plot.columns.some((column) => column.values.some((v) => v > 0));
    case 'area':
    case 'spark':
      return plot.points.some((v) => v !== 0);
    case 'donut':
      return plot.rings.length > 0;
    case 'meters':
      return plot.rows.length > 0;
    case 'strip':
      return plot.parts.some((part) => part.value > 0);
    case 'sankey':
      return plot.flow.src.some(([, v]) => v > 0);
    case 'gantt':
    default:
      return plot.lanes.length > 0;
  }
}

function Axis({ labels }: { readonly labels: readonly string[] }) {
  const last = labels.length - 1;
  const shown =
    labels.length <= 4 ? labels : [labels[0], labels[Math.floor(last / 2)], labels[last]];
  return (
    <div className={faces.axis} aria-hidden="true">
      {shown.map((label, idx) => (
        <span key={`${label}-${idx}`}>{label}</span>
      ))}
    </div>
  );
}

function SliceRow(props: {
  readonly slice: ChartSlice;
  readonly swatch?: ReactNode;
  readonly open?: StencilOpen;
}) {
  const { slice, swatch, open } = props;
  const inner = (
    <>
      {swatch}
      <span className={faces.sliceLabel}>{slice.label}</span>
      <span className={faces.sliceValue}>{slice.display}</span>
    </>
  );
  return open ? (
    <button type="button" className={faces.slice} onClick={() => open({ category: slice.id })}>
      {inner}
    </button>
  ) : (
    <div className={faces.slice}>{inner}</div>
  );
}

interface PlotProps {
  readonly plot: ChartPlot;
  readonly label: string;
  readonly open?: StencilOpen;
  /** A 1x1 card draws the mark alone, without its axis or legend. */
  readonly compact: boolean;
  /** True when both dimensions exceed 1 cell (2x2 large card). */
  readonly large: boolean;
  /** How many legend, meter or Gantt lane rows fit. */
  readonly limit: number;
}

/** The picture itself, named for a screen reader; rows beside it stay buttons. */
function Mark({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className={faces.mark} role="img" aria-label={label}>
      {children}
    </div>
  );
}

function ChartPlotView({ plot, label, open, compact, large, limit }: PlotProps) {
  switch (plot.variant) {
    case 'bars': {
      const ax = plot.columns.map((column) => column.label);
      const cols = plot.columns.map((column) => column.values);
      const series = plot.series ?? [];
      return (
        <div className={faces.plot} data-variant="bars">
          <Mark label={label}>
            <V8Bars d={{ cols, ax, slots: Math.max(cols.length, plot.slots ?? 0) }} />
          </Mark>
          {compact ? null : <Axis labels={ax} />}
          {compact || series.length < 2 ? null : (
            <ul className={faces.legend} aria-label="Series">
              {series.map((name, idx) => (
                <li key={name} className={faces.key}>
                  <span className={faces.swatch} data-series={idx % 4} aria-hidden="true" />
                  {name}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    case 'area':
    case 'spark':
      return (
        <div className={faces.plot} data-variant={plot.variant}>
          <Mark label={label}>
            <V8Area v={plot.points} />
          </Mark>
          {plot.variant === 'area' && plot.axis && !compact ? <Axis labels={plot.axis} /> : null}
        </div>
      );
    case 'donut':
      return (
        <div
          className={faces.donut}
          data-variant="donut"
          data-compact={compact ? 'true' : undefined}
        >
          <span className={faces.donutRings} role="img" aria-label={label}>
            <V8YearRings
              rings={plot.rings.map(
                (ring, idx) =>
                  [ring.label, ring.pct, RING_COLORS[idx % RING_COLORS.length]] as const,
              )}
            />
          </span>
          {compact ? null : (
            <ul className={faces.slices}>
              {plot.rings.slice(0, Math.min(3, limit)).map((ring, idx) => (
                <li key={ring.id}>
                  <SliceRow
                    slice={ring}
                    open={open}
                    swatch={<span className={faces.swatch} data-ring={idx} aria-hidden="true" />}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    case 'meters':
      return (
        <ul className={faces.slices} data-variant="meters" aria-label={label}>
          {plot.rows.slice(0, Math.max(1, Math.floor(limit * 0.75))).map((row) => (
            <li key={row.id}>
              <SliceRow slice={row} open={open} />
              <V8Meters rows={[['', row.value, row.max, '']]} tight />
            </li>
          ))}
        </ul>
      );
    case 'strip':
      return (
        <div className={faces.plot} data-variant="strip">
          <Mark label={label}>
            <V8Strip
              parts={plot.parts.map(
                (part, idx) => [part.value, SERIES_COLORS[idx % SERIES_COLORS.length]] as const,
              )}
            />
          </Mark>
          {compact ? null : (
            <ul className={faces.slices}>
              {plot.parts.slice(0, limit).map((part, idx) => (
                <li key={part.id}>
                  <SliceRow
                    slice={part}
                    open={open}
                    swatch={
                      <span className={faces.swatch} data-series={idx % 5} aria-hidden="true" />
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    case 'sankey': {
      if (large) {
        return (
          <div className={faces.plot} data-variant="sankey">
            <Mark label={label}>
              <V8Sankey f={plot.flow} />
            </Mark>
          </div>
        );
      }
      const total = plot.flow.src.reduce((sum, [, val]) => sum + Math.max(0, val), 0);
      return (
        <div className={faces.plot} data-variant="sankey-compact" data-compact-flow="true">
          <Mark label={label}>
            <V8Strip
              parts={plot.flow.src.map(
                ([, val], idx) => [val, SERIES_COLORS[idx % SERIES_COLORS.length]] as const,
              )}
            />
          </Mark>
          {compact ? null : (
            <ul className={faces.slices}>
              {plot.flow.src.slice(0, limit).map(([name, val], idx) => {
                const pct = total > 0 ? `${Math.round((val / total) * 100)}%` : '0%';
                return (
                  <li key={`${name}-${idx}`}>
                    <SliceRow
                      slice={{ id: name.toLowerCase(), label: name, display: pct }}
                      open={open}
                      swatch={
                        <span className={faces.swatch} data-series={idx % 5} aria-hidden="true" />
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      );
    }
    case 'gantt':
      return (
        <div className={faces.plot} data-variant="gantt">
          <Mark label={label}>
            <V8Gantt lanes={plot.lanes.slice(0, limit)} axis={plot.axis} todayPct={plot.todayPct} />
          </Mark>
        </div>
      );
  }
}

/** chart: the headline, its chip and line, then the one chart or its zero line. */
export function ChartStencil({ model, view, open }: StencilProps<ChartModel>) {
  const compact = view.sizeClass === '1x1';
  const live = view.visibility === 'summary' ? undefined : open;
  return (
    <StencilShell
      kind="chart"
      view={view}
      head={
        <>
          <StencilHeadline
            value={model.headline}
            status={model.status}
            large={view.sizeClass === 'large'}
          />
          {model.line && !compact ? <StencilLine>{model.line}</StencilLine> : null}
        </>
      }
      body={
        !plotHasData(model.plot) ? (
          <StencilZero>{model.zeroLine}</StencilZero>
        ) : !plotFits(model.plot.variant, view) ? undefined : (
          <ChartPlotView
            plot={model.plot}
            label={model.plotLabel}
            open={live}
            compact={compact}
            large={view.size.rowSpan > 1 && view.size.colSpan > 1}
            limit={rowCapacity(view, model.plot.variant === 'gantt' ? GANTT_AXIS : 0)}
          />
        )
      }
      foot={<StencilButton action={model.action} open={open} />}
    />
  );
}
