import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { PhilCitation, PhilMetricBlock as PhilMetricBlockData } from '@/types/philEnvelope';
import { PhilBlockCitations } from './PhilBlockCitations';
import {
  pillarAccentStyleVars,
  readBlockPillarAccent,
  type PhilBlockPillarAccent,
} from './philBlockAccent';
import styles from './philPillarBlock.module.css';

export type PhilAccentedMetricBlock = PhilMetricBlockData & {
  accent?: PhilBlockPillarAccent;
};

/**
 * Metric block: a single KPI stat (label + pre-formatted value + optional unit /
 * delta / caption). `value` is already a display string (no client-side math, no
 * locale branch). The delta direction renders an icon AND a text label, so the
 * trend is conveyed to assistive tech, not by color alone (WCAG). Any
 * `block.citations` render below the stat as `PhilCitationPill` rows so the figure
 * states its source. Founder owns the final visual design; this is a minimal,
 * token-aligned stat.
 */
export interface PhilMetricBlockProps {
  block: PhilAccentedMetricBlock;
  /** Citations channel: navigate to a citation's source tab (see `PhilBlockContext`). */
  onCitationActivate?: (citation: PhilCitation) => void;
  showCitations?: boolean;
  'data-testid'?: string;
}

const baseLayoutStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.15rem',
  padding: '0.7rem 0.85rem',
  borderRadius: 12,
};

const surfaceStyle: React.CSSProperties = {
  ...baseLayoutStyle,
  border: '1px solid var(--ml-color-border-subtle, rgba(20, 18, 13, 0.08))',
  background: String(neutralGlass().background),
};

const labelStyle: React.CSSProperties = {
  fontSize: '0.68rem',
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'var(--ml-color-text-muted, #94a3b8)',
};

const valueRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  gap: '0.35rem',
};

const valueStyle: React.CSSProperties = {
  fontSize: '1.35rem',
  fontWeight: 800,
  color: 'var(--ml-color-text-primary, #1c1917)',
  lineHeight: 1.1,
};

const unitStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ml-color-text-muted, #57534e)',
};
const captionStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  color: 'var(--ml-color-text-muted, #78716c)',
};

const DIRECTION_LABEL: Record<NonNullable<PhilMetricBlockData['deltaDirection']>, string> = {
  up: 'increase',
  down: 'decrease',
  flat: 'no change',
};

function DeltaIcon({
  direction,
}: {
  direction: NonNullable<PhilMetricBlockData['deltaDirection']>;
}) {
  if (direction === 'up') return <ArrowUpRight size={13} aria-hidden />;
  if (direction === 'down') return <ArrowDownRight size={13} aria-hidden />;
  return <Minus size={13} aria-hidden />;
}

export function PhilMetricBlock({
  block,
  onCitationActivate,
  showCitations = true,
  'data-testid': testId = 'phil-block-metric',
}: PhilMetricBlockProps) {
  const direction = block.deltaDirection;
  const accent = readBlockPillarAccent(block);
  const containerStyle = accent
    ? { ...baseLayoutStyle, ...pillarAccentStyleVars(accent) }
    : surfaceStyle;
  return (
    <div
      className={accent ? styles.metricAccented : undefined}
      style={containerStyle}
      data-testid={testId}
      data-block-kind="metric"
      data-accent={accent}
    >
      <span style={labelStyle}>{block.label}</span>
      <span style={valueRowStyle}>
        <span style={valueStyle} data-testid="phil-block-metric-value">
          {block.value}
        </span>
        {block.unit ? <span style={unitStyle}>{block.unit}</span> : null}
      </span>
      {block.delta ? (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.2rem',
            fontSize: '0.74rem',
            fontWeight: 700,
            color:
              direction === 'down'
                ? 'var(--ml-color-danger-ink, #b45309)'
                : 'var(--ml-color-success, #15803d)',
          }}
          data-testid="phil-block-metric-delta"
        >
          {direction ? <DeltaIcon direction={direction} /> : null}
          <span>{block.delta}</span>
          {direction ? (
            <span
              style={{
                position: 'absolute',
                width: 1,
                height: 1,
                overflow: 'hidden',
                clip: 'rect(0 0 0 0)',
              }}
            >
              {DIRECTION_LABEL[direction]}
            </span>
          ) : null}
        </span>
      ) : null}
      {block.caption ? <span style={captionStyle}>{block.caption}</span> : null}
      {showCitations ? (
        <PhilBlockCitations citations={block.citations} onCitationActivate={onCitationActivate} />
      ) : null}
    </div>
  );
}
