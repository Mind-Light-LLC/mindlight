import React from 'react';
import { Loader2 } from 'lucide-react';
import { Skeleton } from './Skeleton';

/**
 * Unified loading surface.
 *
 * Replaces the 3 hand-rolled loading screens and centralizes the
 * spinner + skeleton + progress patterns.
 *
 * ```tsx
 * <LoadingState variant="spinner" label="Loading grants…" />
 * <LoadingState variant="skeleton" />
 * <LoadingState variant="spinner" fullscreen />
 * ```
 */

export type LoadingStateVariant = 'spinner' | 'skeleton' | 'progress';
export type LoadingStateSize = 'sm' | 'md' | 'lg';

export interface LoadingStateProps {
  variant?: LoadingStateVariant;
  size?: LoadingStateSize;
  label?: string;
  fullscreen?: boolean;
  progress?: number;
  className?: string;
  style?: React.CSSProperties;
}

const SPINNER_SIZE: Record<LoadingStateSize, number> = {
  sm: 18,
  md: 28,
  lg: 40,
};

const FONT_SIZE: Record<LoadingStateSize, string> = {
  sm: '0.75rem',
  md: '0.85rem',
  lg: '1rem',
};

const Spinner: React.FC<{ size: number; label?: string; fontSize: string }> = ({
  size,
  label,
  fontSize,
}) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: label ? '0.6rem' : 0,
      color: 'rgba(255,255,255,0.75)',
    }}
  >
    <Loader2
      size={size}
      aria-hidden="true"
      style={{
        color: '#D4AF37',
        animation: 'mlLoadingSpinner 0.9s linear infinite',
      }}
    />
    {label && <div style={{ fontSize, opacity: 0.75 }}>{label}</div>}
  </div>
);

const ProgressBar: React.FC<{ progress: number; label?: string; fontSize: string }> = ({
  progress,
  label,
  fontSize,
}) => {
  const clamped = Math.max(0, Math.min(100, progress));
  return (
    <div style={{ width: '100%', maxWidth: 280 }}>
      {label && (
        <div
          style={{
            fontSize,
            opacity: 0.75,
            marginBottom: '0.45rem',
            color: 'rgba(255,255,255,0.8)',
          }}
        >
          {label}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{
          width: '100%',
          height: 6,
          borderRadius: 999,
          background: 'rgba(255,255,255,0.08)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #D4AF37 0%, #F4D050 50%, #D4AF37 100%)',
            transition: 'width 220ms ease',
          }}
        />
      </div>
    </div>
  );
};

const SkeletonStack: React.FC = () => (
  <div style={{ width: '100%', maxWidth: 420 }}>
    <Skeleton shape="line" width="40%" />
    <Skeleton shape="line" width="75%" />
    <Skeleton shape="rect" height={72} />
  </div>
);

export const LoadingState: React.FC<LoadingStateProps> = ({
  variant = 'spinner',
  size = 'md',
  label,
  fullscreen = false,
  progress = 0,
  className,
  style,
}) => {
  const containerStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: fullscreen ? 0 : '1.5rem',
    ...(fullscreen
      ? {
          position: 'fixed',
          inset: 0,
          zIndex: 10500,
          background: 'rgba(10,10,10,0.7)',
          backdropFilter: 'blur(6px)',
        }
      : {}),
    ...style,
  };

  return (
    <div
      className={className}
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={containerStyle}
    >
      <style>
        {`@keyframes mlLoadingSpinner {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }`}
      </style>
      {variant === 'spinner' && (
        <Spinner size={SPINNER_SIZE[size]} label={label} fontSize={FONT_SIZE[size]} />
      )}
      {variant === 'skeleton' && <SkeletonStack />}
      {variant === 'progress' && (
        <ProgressBar progress={progress} label={label} fontSize={FONT_SIZE[size]} />
      )}
    </div>
  );
};
