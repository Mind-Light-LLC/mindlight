/**
 * resolveOrgTheme — the single read point for a nonprofit's resolved Discovery
 * Map theme. Both the editor preview and the public page resolve through here,
 * so theming behaves identically on both surfaces.
 */
import {
  PLATFORM_ACCENT,
  accentHexForThemeColor,
  backgroundPresetById,
  fontPairingById,
} from './appearancePresets';

/** The curated appearance bag persisted on nonprofits.appearance (jsonb). */
export interface OrgAppearance {
  backgroundPreset?: string | null;
  backgroundImageUrl?: string | null;
  scrim?: number | null;
  fontPairing?: string | null;
  accentHex?: string | null;
}

/** The fully resolved theme consumed by OrgThemeProvider / PublicProfileLayout. */
export interface OrgTheme {
  accent: string;
  backgroundCss: string;
  fontHeading: string;
  fontBody: string;
  scrim: number;
}

export interface ResolveOrgThemeInput {
  appearance?: OrgAppearance | null;
  /** Existing coarse accent enum (gold, sage, ocean, coral, lavender). */
  theme_color?: string | null;
}

export const DEFAULT_SCRIM = 0.4;
export const SCRIM_MIN = 0;
export const SCRIM_MAX = 0.85;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Strip characters that could break out of a CSS url("...") token. */
function cssUrlSafe(url: string): string {
  return url.replace(/["'\\)]/g, '').trim();
}

/** Defensively parse the appearance jsonb (may be {}, null, or malformed). */
export function parseAppearance(raw: unknown): OrgAppearance {
  if (!raw || typeof raw !== 'object') return {};
  const a = raw as Record<string, unknown>;
  const out: OrgAppearance = {};
  if (typeof a.backgroundPreset === 'string') out.backgroundPreset = a.backgroundPreset;
  if (typeof a.backgroundImageUrl === 'string') out.backgroundImageUrl = a.backgroundImageUrl;
  if (typeof a.scrim === 'number') out.scrim = a.scrim;
  if (typeof a.fontPairing === 'string') out.fontPairing = a.fontPairing;
  if (typeof a.accentHex === 'string') out.accentHex = a.accentHex;
  return out;
}

export function resolveOrgTheme(input: ResolveOrgThemeInput): OrgTheme {
  const appearance = parseAppearance(input.appearance);
  const scrim = clamp(appearance.scrim ?? DEFAULT_SCRIM, SCRIM_MIN, SCRIM_MAX);

  // accentHex (explicit choice) wins; then the coarse theme_color enum; then
  // the platform default. Never falls through to gold by accident.
  const accent =
    appearance.accentHex || accentHexForThemeColor(input.theme_color) || PLATFORM_ACCENT;

  const font = fontPairingById(appearance.fontPairing);

  let backgroundCss: string;
  if (appearance.backgroundImageUrl) {
    backgroundCss =
      `linear-gradient(rgba(8,11,18,${scrim}), rgba(8,11,18,${scrim})), ` +
      `url("${cssUrlSafe(appearance.backgroundImageUrl)}") center / cover no-repeat`;
  } else {
    backgroundCss = backgroundPresetById(appearance.backgroundPreset).css;
  }

  return {
    accent,
    backgroundCss,
    fontHeading: font.heading,
    fontBody: font.body,
    scrim,
  };
}
