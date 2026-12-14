/**
 * OrgThemeProvider — publishes a resolved OrgTheme as CSS custom properties
 * (--org-accent, --org-bg, --org-font-heading, --org-font-body) on a wrapper.
 *
 * Descendant Discovery Map components read those variables, so org theming is
 * applied in one place. Trust and verification UI is wrapped in
 * PlatformLockedRegion, which re-declares the variables back to platform values.
 */
import React from 'react';
import type { OrgTheme } from './resolveOrgTheme';

export interface OrgThemeProviderProps {
  theme: OrgTheme;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export function OrgThemeProvider({ theme, children, style }: OrgThemeProviderProps) {
  const vars = {
    '--org-accent': theme.accent,
    '--org-bg': theme.backgroundCss,
    '--org-font-heading': theme.fontHeading,
    '--org-font-body': theme.fontBody,
    ...style,
  } as React.CSSProperties;
  return <div style={vars}>{children}</div>;
}
