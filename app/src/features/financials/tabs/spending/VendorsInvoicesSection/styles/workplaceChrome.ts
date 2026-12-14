import { brand, ink, semantic, surface } from '@styles/tokens';

/** Token-backed chrome for Vendors workplace (design-gate safe). */
export const chrome = {
  text: ink[900],
  textMuted: ink[500],
  textSecondary: ink[600],
  surfaceRaised: surface.raised,
  surfaceSunk: surface.sunk,
  surfaceDark: surface.dark,
  accent: brand.gold,
  info: semantic.info,
  success: semantic.success,
  successDeep: semantic.successDeep,
  disabledBg: 'rgba(0,0,0,0.06)',
  disabledText: ink[400],
  sunkWash: 'rgba(0,0,0,0.04)',
  infoSolid: semantic.info,
  infoTextOnSolid: surface.raised,
  darkSolid: surface.dark,
  darkTextOnSolid: surface.raised,
  accentSolid: brand.gold,
  accentTextOnSolid: surface.raised,
} as const;
