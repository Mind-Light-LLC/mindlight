/**
 * Curated appearance presets for a nonprofit's public Discovery Map profile.
 *
 * Theming is curated, not freeform: orgs pick from these sets so every public
 * profile stays legible and on-platform. Backgrounds, fonts, and accents are
 * defined here once and read through resolveOrgTheme.
 */

export interface BackgroundPreset {
  id: string;
  label: string;
  /** CSS background value applied to the profile root. */
  css: string;
  /** Whether the preset reads light or dark — drives contrast defaults. */
  surface: 'light' | 'dark';
  /** Representative solid color, used for accent contrast checks. */
  sampleColor: string;
}

/** Default background when an org has not chosen one. */
export const DEFAULT_BACKGROUND_ID = 'midnight';

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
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

export interface FontPairing {
  id: string;
  label: string;
  /** CSS font-family stack for headings. */
  heading: string;
  /** CSS font-family stack for body text. */
  body: string;
}

export const DEFAULT_FONT_PAIRING_ID = 'manrope';

/**
 * Font pairings use fonts index.html already loads (Fraunces, Manrope) plus
 * system-stack alternatives, so no external font loading is introduced.
 *
 * **The default pairing's heading became Fraunces on 2026-08-12.** The public
 * profile is a listing, and its title has to carry like one; set in the same
 * Manrope as the body copy around it, an organization's name read as a form
 * label. Fraunces is the display serif this product already sets workspace
 * titles in (`src/styles/tokens.ts`), it is loaded site-wide, and it is
 * CSP-allowed, so this is the brand's own face rather than a new dependency.
 *
 * **The `id` stays `manrope` deliberately.** It is a stored key: orgs carry it
 * in `nonprofits.appearance.fontPairing`, and renaming it would silently drop
 * every org that has chosen a pairing back to the default. Only the label and
 * the heading stack moved. An org that picked Editorial or Modern is untouched.
 */
export const FONT_PAIRINGS: FontPairing[] = [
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

export interface ThemeAccent {
  id: string;
  label: string;
  hex: string;
}

/**
 * The five accents, lifted from THEME_COLORS in NonprofitDetail so there is one
 * definition. Gold is the verified-mark color and is reserved — it is excluded
 * from SELECTABLE_ACCENTS so an org cannot adopt it as decoration.
 */
export const THEME_ACCENTS: ThemeAccent[] = [
  { id: 'gold', label: 'Gold', hex: '#D4AF37' },
  { id: 'sage', label: 'Sage Green', hex: '#87AE73' },
  { id: 'ocean', label: 'Ocean Blue', hex: '#3A7CA5' },
  { id: 'coral', label: 'Sunset Coral', hex: '#E07A5F' },
  { id: 'lavender', label: 'Lavender', hex: '#9D8AA5' },
];

/** Accents offered in the editor. Gold is reserved for verified marks. */
export const SELECTABLE_ACCENTS: ThemeAccent[] = THEME_ACCENTS.filter((a) => a.id !== 'gold');

/** The reserved verified-mark accent — never offered to orgs. */
export const RESERVED_ACCENT_HEX = '#D4AF37';

/** Platform default accent when an org has chosen nothing. */
export const PLATFORM_ACCENT = '#0ea5e9';

export function backgroundPresetById(id: string | undefined | null): BackgroundPreset {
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
