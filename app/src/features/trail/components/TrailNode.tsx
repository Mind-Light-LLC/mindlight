import React from 'react';
import { TrustBadge } from '@components/ui/trust';
import { colors, radius, typography } from '@styles/tokens';
import { TRAIL_DIM_OPACITY, TRAIL_LAYOUT } from '../trailTokens';
import type { TrailNodeModel } from '../types';

/**
 * A single Trail node card: title, one figure, status chip, trust badge slot,
 * and the dimmed / selected / unlinked states. Presentational and read-only.
 *
 * Accessibility: the card is a real `<button>` (keyboard reachable, focus ring),
 * carries `aria-pressed` for its selected state, and announces an unlinked node
 * so the honest partial trail is conveyed without relying on color alone.
 */

export interface TrailNodeProps {
  node: TrailNodeModel;
  accentColor: string;
  /** Dense layout (narrower card) for tablet widths. */
  dense?: boolean;
  selected: boolean;
  /** True when this node is part of the lifted lineage (or no lineage is active). */
  lifted: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

function TrailNodeComponent({
  node,
  accentColor,
  dense = false,
  selected,
  lifted,
  onHover,
  onSelect,
}: TrailNodeProps) {
  const width = dense ? TRAIL_LAYOUT.nodeWidthDense : TRAIL_LAYOUT.nodeWidth;

  const rootStyle: React.CSSProperties = {
    width,
    minHeight: 84,
    textAlign: 'left',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.4rem',
    padding: '0.6rem 0.7rem',
    background: colors.white,
    border: selected
      ? `2px solid ${accentColor}`
      : node.unlinked
        ? `1px dashed ${colors.textPlaceholder}`
        : `1px solid ${colors.overlay8}`,
    borderRadius: radius.lg,
    boxShadow: selected ? `0 6px 18px ${colors.overlay10}` : TRAIL_LAYOUT.nodeShadow,
    cursor: 'pointer',
    opacity: lifted ? 1 : TRAIL_DIM_OPACITY,
    transition: 'opacity 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
    fontFamily: TRAIL_LAYOUT.fontFamily,
  };

  const titleStyle: React.CSSProperties = {
    margin: 0,
    fontSize: typography.sm,
    fontWeight: 800,
    color: colors.textPrimary,
    lineHeight: 1.25,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
  };

  const figureStyle: React.CSSProperties = {
    fontSize: typography.base,
    fontWeight: 700,
    color: accentColor,
    fontVariantNumeric: 'tabular-nums',
  };

  const chipStyle: React.CSSProperties = {
    alignSelf: 'flex-start',
    fontSize: typography.xs,
    fontWeight: 700,
    textTransform: 'capitalize',
    color: colors.textSecondary,
    background: colors.overlay4,
    borderRadius: radius.pill,
    padding: '1px 8px',
  };

  return (
    <button
      type="button"
      style={rootStyle}
      aria-pressed={selected}
      aria-label={node.unlinked ? `${node.title}, not yet connected to a program` : node.title}
      data-node-id={node.id}
      data-unlinked={node.unlinked || undefined}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(node.id)}
      onBlur={() => onHover(null)}
      onClick={() => onSelect(node.id)}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
        <h4 style={titleStyle}>{node.title}</h4>
        {node.verificationLevel ? (
          <TrustBadge level={node.verificationLevel} size="xs" showLabel={false} />
        ) : null}
      </div>
      {node.figureLabel ? (
        <span style={figureStyle}>
          {node.figureLabel}
          {node.approximate ? (
            <span
              style={{ fontSize: typography.xs, color: colors.textMuted, marginLeft: 4 }}
              title="Approximate: figures span more than one currency"
            >
              approx
            </span>
          ) : null}
        </span>
      ) : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
        {node.status ? <span style={chipStyle}>{node.status}</span> : null}
        {node.unlinked ? (
          <span
            style={{
              fontSize: typography.xs,
              fontWeight: 700,
              color: colors.warningDark,
            }}
          >
            Not yet linked
          </span>
        ) : null}
      </div>
    </button>
  );
}

export const TrailNode = React.memo(TrailNodeComponent);
