import React from 'react';

/**
 * Content placeholder bones used inside `<LoadingState variant="skeleton">`
 * or inline wherever loading content has a known layout.
 *
 * ```tsx
 * <Skeleton shape="avatar" />
 * <Skeleton shape="line" width="60%" />
 * <Skeleton shape="rect" height={120} count={3} />
 * ```
 */

export type SkeletonShape = 'line' | 'circle' | 'rect' | 'avatar';

export interface SkeletonProps {
  shape?: SkeletonShape;
  width?: number | string;
  height?: number | string;
  count?: number;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
}

const SHAPE_DEFAULTS: Record<SkeletonShape, { width: string; height: string; radius: string }> = {
  line: { width: '100%', height: '0.75rem', radius: '4px' },
  circle: { width: '40px', height: '40px', radius: '50%' },
  rect: { width: '100%', height: '80px', radius: '10px' },
  avatar: { width: '40px', height: '40px', radius: '50%' },
};

const normalize = (value: number | string | undefined) =>
  typeof value === 'number' ? `${value}px` : value;

export const Skeleton: React.FC<SkeletonProps> = ({
  shape = 'line',
  width,
  height,
  count = 1,
  className,
  style,
  'aria-label': ariaLabel = 'Loading…',
}) => {
  const defaults = SHAPE_DEFAULTS[shape];
  const resolvedWidth = normalize(width) ?? defaults.width;
  const resolvedHeight = normalize(height) ?? defaults.height;

  const baseStyle: React.CSSProperties = {
    display: 'block',
    width: resolvedWidth,
    height: resolvedHeight,
    borderRadius: defaults.radius,
    background:
      'linear-gradient(90deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.12) 50%, rgba(255,255,255,0.05) 100%)',
    backgroundSize: '200% 100%',
    animation: 'mlSkeletonShimmer 1.3s ease-in-out infinite',
  };

  const bones = Array.from({ length: count }, (_, i) => (
    <span
      key={i}
      aria-hidden={i > 0 ? 'true' : undefined}
      className={className}
      style={{
        ...baseStyle,
        marginTop: i === 0 ? 0 : '0.5rem',
        ...style,
      }}
    />
  ));

  return (
    <span
      role="status"
      aria-label={ariaLabel}
      aria-busy="true"
      style={{ display: 'inline-block', width: '100%' }}
    >
      <style>
        {`@keyframes mlSkeletonShimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }`}
      </style>
      {bones}
    </span>
  );
};
