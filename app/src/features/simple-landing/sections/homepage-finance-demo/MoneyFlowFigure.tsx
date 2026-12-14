import React from 'react';

import type { FinanceView } from './demoData';
import styles from './panels.module.css';

interface FlowBandProps {
  x: number;
  y: number;
  h: number;
  w?: number;
  label: string;
  amount: string;
  color: string;
  labelSide: 'left' | 'right';
  /** The workplace this band summarizes; clicking the band opens it. */
  door: FinanceView;
  hairline?: boolean;
  onOpen: (view: FinanceView) => void;
}

/** One clickable band in the money flow figure. */
function FlowBand({
  x,
  y,
  h,
  w = 13,
  label,
  amount,
  color,
  labelSide,
  door,
  hairline = false,
  onOpen,
}: FlowBandProps): JSX.Element {
  const textX = labelSide === 'left' ? x - 10 : x + w + 10;
  const anchor = labelSide === 'left' ? 'end' : 'start';
  const mid = y + h / 2;
  const open = () => onOpen(door);
  return (
    <g
      className={styles.flowBand}
      role="button"
      tabIndex={0}
      aria-label={`${label}, ${amount}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
    >
      <rect
        x={x}
        y={y}
        width={w}
        height={Math.max(h, 1)}
        rx={2}
        fill={color}
        opacity={hairline ? 0.5 : 1}
      />
      {h >= 24 ? (
        <>
          <text x={textX} y={mid - 2} textAnchor={anchor} className={styles.flowLabel}>
            {label}
          </text>
          <text x={textX} y={mid + 13} textAnchor={anchor} className={styles.flowAmount}>
            {amount}
          </text>
        </>
      ) : (
        <text x={textX} y={mid + 4} textAnchor={anchor} className={styles.flowLabel}>
          {`${label} ${amount}`}
        </text>
      )}
    </g>
  );
}

interface RibbonProps {
  fromX: number;
  fromY0: number;
  fromY1: number;
  toX: number;
  toY0: number;
  toY1: number;
  color: string;
  opacity?: number;
}

/** The soft connector between two bands. Decorative; the bands carry the doors. */
function Ribbon({
  fromX,
  fromY0,
  fromY1,
  toX,
  toY0,
  toY1,
  color,
  opacity = 0.16,
}: RibbonProps): JSX.Element {
  const mid = (fromX + toX) / 2;
  const d = `M${fromX},${fromY0} C${mid},${fromY0} ${mid},${toY0} ${toX},${toY0} L${toX},${toY1} C${mid},${toY1} ${mid},${fromY1} ${fromX},${fromY1} Z`;
  return <path d={d} fill={color} opacity={opacity} />;
}

interface MoneyFlowFigureProps {
  onOpen: (view: FinanceView) => void;
}

/**
 * The three-column money flow: where it came from, what it may do, where it
 * went. Every band is a door into the workplace it summarizes, which is the
 * Overview's whole job: a figure a person can act on rather than admire.
 */
export default function MoneyFlowFigure({ onOpen }: MoneyFlowFigureProps): JSX.Element {
  return (
    <svg
      className={styles.flow}
      viewBox="0 0 960 310"
      role="img"
      aria-label="Money flow from sources through funds to uses"
    >
      <text x={0} y={12} className={styles.flowHead}>
        WHERE IT CAME FROM
      </text>
      <text x={452} y={12} className={styles.flowHead}>
        WHAT IT MAY DO
      </text>
      <text x={960} y={12} textAnchor="end" className={styles.flowHead}>
        WHERE IT WENT
      </text>

      <Ribbon fromX={150} fromY0={40} fromY1={130} toX={452} toY0={40} toY1={160} color="#4ade80" />
      <Ribbon
        fromX={150}
        fromY0={172}
        fromY1={252}
        toX={452}
        toY0={222}
        toY1={282}
        color="#fbbf24"
      />
      <Ribbon
        fromX={150}
        fromY0={269}
        fromY1={291}
        toX={452}
        toY0={170}
        toY1={192}
        color="#60a5fa"
      />
      <Ribbon
        fromX={508}
        fromY0={40}
        fromY1={140}
        toX={810}
        toY0={34}
        toY1={134}
        color="#22c55e"
        opacity={0.14}
      />
      <Ribbon
        fromX={508}
        fromY0={150}
        fromY1={203}
        toX={810}
        toY0={200}
        toY1={253}
        color="#22c55e"
        opacity={0.14}
      />
      <Ribbon
        fromX={508}
        fromY0={222}
        fromY1={272}
        toX={810}
        toY0={140}
        toY1={190}
        color="#22c55e"
        opacity={0.14}
      />
      <Ribbon
        fromX={508}
        fromY0={203}
        fromY1={213}
        toX={810}
        toY0={262}
        toY1={291}
        color="#b4bfb7"
        opacity={0.35}
      />

      <FlowBand
        x={137}
        y={34}
        h={125}
        label="Individual gifts"
        amount="$96K"
        color="#4ade80"
        labelSide="left"
        door="money-in"
        onOpen={onOpen}
      />
      <FlowBand
        x={137}
        y={168}
        h={92}
        label="Grants"
        amount="$71K"
        color="#fbbf24"
        labelSide="left"
        door="money-in"
        onOpen={onOpen}
      />
      <FlowBand
        x={137}
        y={269}
        h={22}
        label="Events"
        amount="$17K"
        color="#60a5fa"
        labelSide="left"
        door="money-in"
        onOpen={onOpen}
      />

      <FlowBand
        x={452}
        y={34}
        h={179}
        w={56}
        label="Unrestricted"
        amount="$138K"
        color="#55635d"
        labelSide="right"
        door="funds"
        onOpen={onOpen}
        hairline
      />
      <FlowBand
        x={452}
        y={222}
        h={60}
        w={56}
        label="Restricted"
        amount="$46K"
        color="#55635d"
        labelSide="right"
        door="funds"
        onOpen={onOpen}
        hairline
      />

      <FlowBand
        x={810}
        y={34}
        h={157}
        label="Programs"
        amount="$121K"
        color="#22c55e"
        labelSide="right"
        door="spending"
        onOpen={onOpen}
      />
      <FlowBand
        x={810}
        y={200}
        h={53}
        label="Operations"
        amount="$41K"
        color="#22c55e"
        labelSide="right"
        door="spending"
        onOpen={onOpen}
      />
      <FlowBand
        x={810}
        y={262}
        h={29}
        label="Not yet coded"
        amount="$22K"
        color="#b4bfb7"
        labelSide="right"
        door="spending"
        onOpen={onOpen}
        hairline
      />
    </svg>
  );
}
