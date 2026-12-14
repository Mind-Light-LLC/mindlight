/**
 * Shared nonprofit brand theme presets and resolvers used by composed documents
 * and public organization pages.
 */

interface BackgroundPreset {
  id: string;
  label: string;
  css: string;
  surface: 'light' | 'dark';
  sampleColor: string;
}

const DEFAULT_BACKGROUND_ID = 'midnight';

const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'midnight',
    label: 'Midnight',
    css: 'radial-gradient(120% 90% at 50% 0%, #15203a 0%, #0b0f1a 60%)',
    surface: 'dark',
    sampleColor: '#0b0f1a',
  },
  {
    id: 'charcoal',
    label: 'Charcoal',
    css: 'linear-gradient(180deg, #1c1c1f 0%, #0c0c0e 100%)',
    surface: 'dark',
    sampleColor: '#141416',
  },
  {
    id: 'forest',
    label: 'Forest',
    css: 'radial-gradient(120% 90% at 50% 0%, #14342a 0%, #0a1a14 60%)',
    surface: 'dark',
    sampleColor: '#0c1f18',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    css: 'radial-gradient(120% 90% at 50% 0%, #1e1b3a 0%, #0c0a1a 60%)',
    surface: 'dark',
    sampleColor: '#0f0d20',
  },
  {
    id: 'harbor',
    label: 'Harbor',
    css: 'linear-gradient(180deg, #0e2a3a 0%, #08161f 100%)',
    surface: 'dark',
    sampleColor: '#0a1d28',
  },
  {
    id: 'dawn',
    label: 'Dawn',
    css: 'linear-gradient(180deg, #f1f5f9 0%, #e2e8f0 100%)',
    surface: 'light',
    sampleColor: '#eef2f6',
  },
];

interface FontPairing {
  id: string;
  label: string;
  heading: string;
  body: string;
}

const DEFAULT_FONT_PAIRING_ID = 'manrope';

const FONT_PAIRINGS: FontPairing[] = [
  {
    id: 'manrope',
    label: 'Mind Light',
    heading: "'Fraunces', Georgia, 'Times New Roman', serif",
    body: "'Manrope', system-ui, sans-serif",
  },
  {
    id: 'editorial',
    label: 'Editorial',
    heading: "Georgia, 'Times New Roman', serif",
    body: 'system-ui, -apple-system, sans-serif',
  },
  {
    id: 'modern',
    label: 'Modern',
    heading: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    body: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
];

interface ThemeAccent {
  id: string;
  label: string;
  hex: string;
}

const THEME_ACCENTS: ThemeAccent[] = [
  { id: 'gold', label: 'Gold', hex: '#D4AF37' },
  { id: 'sage', label: 'Sage Green', hex: '#87AE73' },
  { id: 'ocean', label: 'Ocean Blue', hex: '#3A7CA5' },
  { id: 'coral', label: 'Sunset Coral', hex: '#E07A5F' },
  { id: 'lavender', label: 'Lavender', hex: '#9D8AA5' },
];

/** Platform default accent when an org has chosen nothing. */
export const PLATFORM_ACCENT = '#0ea5e9';

function backgroundPresetById(id: string | undefined | null): BackgroundPreset {
  return (
    BACKGROUND_PRESETS.find((p) => p.id === id) ??
    BACKGROUND_PRESETS.find((p) => p.id === DEFAULT_BACKGROUND_ID) ??
    BACKGROUND_PRESETS[0]
  );
}

export function fontPairingById(id: string | undefined | null): FontPairing {
  return (
    FONT_PAIRINGS.find((p) => p.id === id) ??
    FONT_PAIRINGS.find((p) => p.id === DEFAULT_FONT_PAIRING_ID) ??
    FONT_PAIRINGS[0]
  );
}

/** Hex for a theme_color enum value (gold, sage, ocean, coral, lavender). */
export function accentHexForThemeColor(themeColor: string | undefined | null): string | null {
  const match = THEME_ACCENTS.find((a) => a.id === themeColor);
  return match ? match.hex : null;
}

/** The curated appearance bag persisted on nonprofits.appearance (jsonb). */
export interface OrgAppearance {
  backgroundPreset?: string | null;
  backgroundImageUrl?: string | null;
  scrim?: number | null;
  fontPairing?: string | null;
  accentHex?: string | null;
}

interface OrgTheme {
  accent: string;
  backgroundCss: string;
  fontHeading: string;
  fontBody: string;
  scrim: number;
}

interface ResolveOrgThemeInput {
  appearance?: OrgAppearance | null;
  theme_color?: string | null;
}

const DEFAULT_SCRIM = 0.4;
const SCRIM_MIN = 0;
const SCRIM_MAX = 0.85;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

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

function parseHex(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const int = parseInt(h, 16);
  if (Number.isNaN(int) || h.length !== 6) return [0, 0, 0];
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function channelToLinear(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

/** Text color to place ON an accent-filled surface such as a primary button. */
export function onAccentText(accentHex: string): string {
  return hexRelativeLuminance(accentHex) > 0.45 ? '#201803' : '#ffffff';
}
