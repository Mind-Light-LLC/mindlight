import React from 'react';
import { radius as radiusScale } from '@styles/tokens';
import { GlassPanel } from './GlassSurfaces';
import styles from './glassSkeleton.module.css';

/**
 * Glass-tier shimmer skeletons.
 *
 * Foundation rule: any surface backed by a fetch renders skeletons until the
 * first response; empty states appear only after a confirmed empty result.
 *
 * Both components announce themselves as busy status regions and hide the
 * decorative shimmer blocks from assistive tech. The shimmer moves a gradient
 * band with transform only; prefers-reduced-motion collapses it to a static
 * block (glassSkeleton.module.css).
 */

interface SkeletonSharedProps {
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
  /** Accessible loading announcement; override per surface. */
  'aria-label'?: string;
}

function Block({ width, height }: { width: string; height: string }): JSX.Element {
  return <span aria-hidden className={styles.block} style={{ width, height, display: 'block' }} />;
}

export interface SkeletonCardProps extends SkeletonSharedProps {
  /** Number of body lines under the title block. */
  lines?: number;
  padding?: string;
}

/** Loading stand-in for a GlassCard: title block plus body lines. */
export function SkeletonCard({
  lines = 3,
  padding = '1.25rem',
  className,
  style,
  'data-testid': testId,
  'aria-label': ariaLabel = 'Loading',
}: SkeletonCardProps): JSX.Element {
  return (
    <GlassPanel padding={padding} className={className} style={style} data-testid={testId}>
      <div role="status" aria-busy="true" aria-label={ariaLabel} className={styles.stack}>
        <Block width="40%" height="1rem" />
        {Array.from({ length: lines }, (_, i) => (
          <Block key={i} width={i === lines - 1 ? '55%' : '90%'} height="0.7rem" />
        ))}
      </div>
    </GlassPanel>
  );
}

export interface SkeletonRowProps extends SkeletonSharedProps {
  /** Reserve space for a leading avatar/icon block. */
  leading?: boolean;
  dense?: boolean;
}

/** Loading stand-in for a GlassListRow: leading block, title + subtitle lines. */
export function SkeletonRow({
  leading = true,
  dense = false,
  className,
  style,
  'data-testid': testId,
  'aria-label': ariaLabel = 'Loading',
}: SkeletonRowProps): JSX.Element {
  const size = dense ? '1.6rem' : '2.2rem';
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={ariaLabel}
      className={[styles.rowLayout, className].filter(Boolean).join(' ')}
      style={{
        padding: dense ? '0.55rem 0.8rem' : '0.85rem 1rem',
        borderRadius: radiusScale.lg,
        ...style,
      }}
      data-testid={testId}
    >
      {leading && (
        <span
          aria-hidden
          className={styles.block}
          style={{ width: size, height: size, borderRadius: radiusScale.full, flexShrink: 0 }}
        />
      )}
      <span className={styles.rowBody}>
        <Block width="45%" height={dense ? '0.7rem' : '0.85rem'} />
        <Block width="70%" height={dense ? '0.55rem' : '0.65rem'} />
      </span>
      <Block width="3.5rem" height={dense ? '0.7rem' : '0.85rem'} />
    </div>
  );
}
