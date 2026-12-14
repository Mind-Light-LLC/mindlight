/**
 * PlatformLockedRegion — a subtree that org theming cannot reach.
 *
 * It re-declares the --org-* custom properties back to fixed platform values,
 * so anything inside (the trust badge, verification UI) renders in platform
 * styling regardless of the org's chosen appearance. Trust is a platform
 * claim, not org-controlled decoration.
 */
import React from 'react';
import { PLATFORM_ACCENT } from './appearancePresets';

const PLATFORM_FONT = "'Manrope', system-ui, sans-serif";

export interface PlatformLockedRegionProps {
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export function PlatformLockedRegion({ children, style }: PlatformLockedRegionProps) {
  const vars = {
    '--org-accent': PLATFORM_ACCENT,
    '--org-font-heading': PLATFORM_FONT,
    '--org-font-body': PLATFORM_FONT,
    display: 'inline-flex',
    ...style,
  } as React.CSSProperties;
  return <div style={vars}>{children}</div>;
}
