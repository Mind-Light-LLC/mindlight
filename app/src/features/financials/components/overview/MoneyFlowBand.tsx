import React from 'react';

import { SurfaceState } from '@components/ui/SurfaceState';
import { fmtCompact } from '../../utils/incomeFormatters';
import { layoutMoneyFlow, ribbonPath, type PlacedBand } from '../../utils/moneyFlowLayout';
import {
  HELD_KEY,
  PRIOR_BALANCE_KEY,
  type ColumnKey,
  type MoneyFlowModel,
} from '../../utils/moneyFlowModel';
import styles from './overview.module.css';
import { categoricalColor } from './programColors';
import { useMeasuredWidth } from './useMeasuredWidth';

/**
 * The Overview money flow: sources, the restrictions they land in, and where
 * the money went. Replaces the four door cards (2026-09-02).
 *
 * The cards each answered one question and none of them put money arriving and
 * money leaving in the same frame. They were also doors, and that part was
 * right, so every band here is a door too: clicking one opens the workplace it
 * summarises, which is strictly more navigation than the cards offered because
 * there are more bands than there were cards.
 *
 * Colour comes from `categoricalColor`, hashed off the channel's stable id, so
 * a channel keeps its hue when another channel out-raises it. Only the SOURCE
 * column is coloured: hue there means "which channel". Funds and uses are drawn
 * in ink and surface tokens because their identity is already carried by
 * position and label, and a second colour system in one figure reads as
 * decoration. Synthetic bands (`held`, `prior-balance`) take a hairline
 * treatment so money that is merely sitting still never looks like a category.
 *
 * ## Sized in pixels, not scaled (2026-09-14)
 *
 * This was a 960x340 viewBox drawn at `width: 100%`, which is a figure that
 * grows with the window: 700px tall on a wide monitor with 20px column heads,
 * 8px labels on a small laptop, and nothing could sit beside it. Now the
 * height is fixed, the width is read off the container, and the layout is
 * computed for that width at 1:1. Labels keep their type size everywhere; the
 * ribbons, which have no natural length, are what stretch.
 */

/** The figure's height. With the card heading and summary it fits the Overview's one-page budget. */
const FIGURE_H = 264;
/** Column heads sit above the flow; the flow is translated down past them. */
const HEAD_Y = 11;
const FLOW_TOP = 34;
const BAND_W = 13;
const FUND_W = 56;
/** What jsdom and SSR draw at. Every earlier test was written against 960. */
const FALLBACK_W = 960;

const LAYOUT = { height: FIGURE_H - FLOW_TOP - 28, gap: 9 };

/**
 * A band too thin to hold its label drops to one line, then to none. Bands are
 * 9px apart, so two full labels on adjacent thin bands collide and BOTH become
 * unreadable, which is worse than one being absent. A band with no visible
 * label is still a door and still carries its full accessible name, and the
 * amounts it drops are all in the summary line beneath the figure.
 */
const TWO_LINE_MIN_H = 26;
const ONE_LINE_MIN_H = 11;

export interface FlowColumns {
  /** Right edge of the source bands; their labels sit to the left. */
  sourcesX: number;
  /** Left edge of the fund column, `FUND_W` wide. */
  fundsX: number;
  /** Left edge of the use bands; their labels sit to the right. */
  usesX: number;
}

/**
 * Where the three columns sit for a given width.
 *
 * The label gutters are what must not shrink: a 12px label needs the same
 * room at every width. They take 18% of the width, floored at 140px (the
 * band, its 10px gap, and "Held, not yet spent" at 12px) and capped at 180px,
 * and the fund column is centred between them. Below the floor a label would
 * run past the card edge and be clipped, which is what the first cut of this
 * did at 1364 wide.
 */
export function flowColumns(width: number): FlowColumns {
  const gutter = Math.min(180, Math.max(140, Math.round(width * 0.18)));
  const sourcesX = gutter;
  const usesX = width - gutter;
  const fundsX = Math.round((sourcesX + usesX - FUND_W) / 2);
  return { sourcesX, fundsX, usesX };
}

/** Which workplace each band opens. */
export type FlowDoor = 'income' | 'funds' | 'spending' | 'inbox';

export interface MoneyFlowBandProps {
  model: MoneyFlowModel;
  /** Opens the workplace a band summarises. */
  onOpen: (door: FlowDoor) => void;
  /** Offered by the not-connected state. Omitted falls back to Integrations. */
  onConnect?: () => void;
  /** Offered by the error state. */
  onRetry?: () => void;
  accent?: string;
}

const doorFor = (band: PlacedBand): FlowDoor => {
  if (band.column === 'sources') return 'income';
  if (band.column === 'funds') return 'funds';
  // "Not yet coded" IS the coding backlog, so it opens the queue that clears
  // it rather than the Spending overview, which would make the reader go and
  // find the Inbox themselves. This carries the deep link the Spending door
  // card used to own.
  if (band.key === 'unclassified') return 'inbox';
  return band.key === HELD_KEY ? 'funds' : 'spending';
};

const fillFor = (band: PlacedBand): string => {
  if (band.synthetic) return 'var(--ml-color-border-strong, #b4bfb7)';
  if (band.column === 'sources') return categoricalColor(band.key);
  if (band.column === 'funds') return 'var(--ml-color-text-muted, #55635d)';
  return 'var(--ml-workspace-accent, #22c55e)';
};

/** One band: a rect, its label, and the amount. The whole group is the door. */
function Band({
  band,
  columns,
  onOpen,
}: {
  band: PlacedBand;
  columns: FlowColumns;
  onOpen: (door: FlowDoor) => void;
}): React.ReactElement {
  const isUses = band.column === 'uses';
  const isFunds = band.column === 'funds';
  const x: Record<ColumnKey, number> = {
    sources: columns.sourcesX,
    funds: columns.fundsX,
    uses: columns.usesX,
  };
  const rectX = isUses || isFunds ? x[band.column] : x.sources - BAND_W;
  const rectW = isFunds ? FUND_W : BAND_W;
  const textX = isUses ? x.uses + BAND_W + 10 : isFunds ? x.funds + 6 : x.sources - BAND_W - 10;
  const anchor = isUses || isFunds ? 'start' : 'end';
  const mid = band.y + band.h / 2;
  const label = `${band.label}, ${fmtCompact(band.amountUsd)}`;
  const open = () => onOpen(doorFor(band));

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      className={styles.band}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
    >
      <rect
        x={rectX}
        y={band.y}
        width={rectW}
        height={Math.max(band.h, 1)}
        rx={2}
        fill={fillFor(band)}
        opacity={isFunds ? 0.18 : 1}
      />
      {isFunds ? (
        <rect x={x.funds} y={band.y} width={3} height={Math.max(band.h, 1)} fill={fillFor(band)} />
      ) : null}
      {band.h >= TWO_LINE_MIN_H ? (
        <>
          <text
            x={textX}
            y={mid - 2}
            textAnchor={anchor}
            style={{ fontSize: 12, fontWeight: 600, fill: 'var(--ml-color-text-primary, #16211c)' }}
          >
            {band.label}
          </text>
          <text
            x={textX}
            y={mid + 13}
            textAnchor={anchor}
            style={{
              fontSize: 11,
              fontVariantNumeric: 'tabular-nums',
              fill: 'var(--ml-color-text-muted, #55635d)',
            }}
          >
            {fmtCompact(band.amountUsd)}
          </text>
        </>
      ) : band.h >= ONE_LINE_MIN_H ? (
        <text
          x={textX}
          y={mid + 4}
          textAnchor={anchor}
          style={{
            fontSize: 11,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            fill: 'var(--ml-color-text-primary, #16211c)',
          }}
        >
          {`${band.label} ${fmtCompact(band.amountUsd)}`}
        </text>
      ) : null}
    </g>
  );
}

const MoneyFlowBand = ({
  model,
  onOpen,
  onConnect,
  onRetry,
  accent,
}: MoneyFlowBandProps): React.ReactElement => {
  const geo = React.useMemo(() => layoutMoneyFlow(model, LAYOUT), [model]);
  const { ref, width } = useMeasuredWidth(FALLBACK_W);
  const columns = React.useMemo(() => flowColumns(width), [width]);

  if (model.state === 'error') {
    return (
      <SurfaceState
        state="error"
        title="Money flow could not be read"
        message="The bank, books and gift reads did not all come back. Nothing below is missing on purpose."
        retry={onRetry}
        accent={accent}
        data-testid="money-flow-error"
      />
    );
  }

  if (model.state === 'not-connected') {
    return (
      <SurfaceState
        state="not-connected"
        source="your bank or your books"
        description="Once money is arriving and expenses are coded, this shows where every dollar came from, what it is allowed to do, and where it went."
        connect={onConnect ? { label: 'Connect a source', onClick: onConnect } : undefined}
        accent={accent}
        data-testid="money-flow-not-connected"
      />
    );
  }

  if (model.state === 'empty') {
    return (
      <SurfaceState
        state="empty"
        title="Nothing recorded yet"
        description="Record a gift or code an expense and the flow from source to restriction to program is drawn here."
        action={{ label: 'Record income', onClick: () => onOpen('income') }}
        secondaryAction={{ label: 'Open the coding inbox', onClick: () => onOpen('inbox') }}
        accent={accent}
        data-testid="money-flow-empty"
      />
    );
  }

  const heldNote =
    model.totals.heldUsd > 0 ? ` · ${fmtCompact(model.totals.heldUsd)} not yet spent` : '';
  const priorNote =
    model.totals.priorBalanceUsd > 0
      ? ` · ${fmtCompact(model.totals.priorBalanceUsd)} drawn from earlier balances`
      : '';

  const summary = `Money flow. In ${fmtCompact(model.totals.inUsd)}, out ${fmtCompact(
    model.totals.outUsd,
  )}. ${model.sources.map((s) => `${s.label} ${fmtCompact(s.amountUsd)}`).join(', ')}. Held in ${model.funds
    .map((f) => `${f.label} ${fmtCompact(f.amountUsd)}`)
    .join(
      ', ',
    )}. Spent on ${model.uses.map((u) => `${u.label} ${fmtCompact(u.amountUsd)}`).join(', ')}.`;

  const heads: Array<{ key: ColumnKey; x: number; anchor: 'start' | 'end'; label: string }> = [
    { key: 'sources', x: 0, anchor: 'start', label: 'WHERE IT CAME FROM' },
    { key: 'funds', x: columns.fundsX, anchor: 'start', label: 'WHAT IT MAY DO' },
    { key: 'uses', x: width, anchor: 'end', label: 'WHERE IT WENT' },
  ];

  return (
    <div ref={ref} data-testid="money-flow-band">
      <svg
        viewBox={`0 0 ${width} ${FIGURE_H}`}
        width="100%"
        height={FIGURE_H}
        role="img"
        aria-label={summary}
        className={styles.figure}
      >
        {heads.map((head) => (
          <text
            key={head.key}
            x={head.x}
            y={HEAD_Y}
            textAnchor={head.anchor}
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: '0.09em',
              fill: 'var(--ml-color-text-muted, #55635d)',
            }}
          >
            {head.label}
          </text>
        ))}

        <g transform={`translate(0, ${FLOW_TOP})`}>
          {geo.ribbons.map((ribbon) => {
            const toFund = model.funds.some((f) => f.key === ribbon.toKey);
            const x1 = toFund ? columns.sourcesX : columns.fundsX + FUND_W;
            const x2 = toFund ? columns.fundsX : columns.usesX;
            const hue =
              ribbon.fromKey === PRIOR_BALANCE_KEY || ribbon.toKey === HELD_KEY
                ? 'var(--ml-color-border-strong, #b4bfb7)'
                : toFund
                  ? categoricalColor(ribbon.fromKey)
                  : 'var(--ml-workspace-accent, #22c55e)';
            return (
              <path
                key={`${ribbon.fromKey}-${ribbon.toKey}-${ribbon.y1}`}
                d={ribbonPath(ribbon, x1, x2)}
                fill={hue}
                opacity={0.28}
              />
            );
          })}

          {geo.bands.map((band) => (
            <Band
              key={`${band.column}-${band.key}`}
              band={band}
              columns={columns}
              onOpen={onOpen}
            />
          ))}
        </g>
      </svg>

      <p className={styles.summary}>
        {fmtCompact(model.totals.inUsd)} in, {fmtCompact(model.totals.outUsd)} out
        {heldNote}
        {priorNote}
      </p>
    </div>
  );
};

export default MoneyFlowBand;
