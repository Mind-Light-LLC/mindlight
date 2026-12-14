/**
 * Per-organization report brand style state (colors, font family, logo,
 * embedded images, and matched past-report metadata) for the Side Portal
 * live document editor. Hydrates automatically from each nonprofit's own
 * stored brand theme (`appearance`, `theme_color`, `logo_url`) and persists
 * custom overrides per nonprofit in localStorage. No em dashes.
 */

export interface SidePortalDocImage {
  id: string;
  src: string;
  alt: string;
  caption?: string;
}

export interface SidePortalDocStyle {
  primaryColor: string;
  accentColor: string;
  fontFamily: string;
  logoDataUrl: string | null;
  matchedSourceName: string | null;
}

export interface SidePortalNonprofitBrandInput {
  id?: string | null;
  name?: string | null;
  theme_color?: string | null;
  logo_url?: string | null;
  appearance?: unknown;
  ein?: string | null;
  city?: string | null;
  state?: string | null;
  website?: string | null;
}

export interface FontOption {
  label: string;
  value: string;
}

export const SIDE_PORTAL_FONT_OPTIONS: readonly FontOption[] = [
  { label: 'Playfair Display', value: '"Playfair Display", Georgia, serif' },
  { label: 'Fraunces', value: '"Fraunces", Georgia, serif' },
  { label: 'Georgia Serif', value: 'Georgia, "Iowan Old Style", serif' },
  { label: 'Merriweather', value: '"Merriweather", Georgia, serif' },
  { label: 'Lora', value: '"Lora", Georgia, serif' },
  { label: 'Manrope', value: '"Manrope", -apple-system, sans-serif' },
  { label: 'Inter', value: '"Inter", -apple-system, sans-serif' },
  { label: 'DM Sans', value: '"DM Sans", -apple-system, sans-serif' },
  { label: 'Montserrat', value: '"Montserrat", -apple-system, sans-serif' },
];

export const SIDE_PORTAL_BRAND_SWATCHES: readonly string[] = [
  '#1e3a5f',
  '#c88a2b',
  '#0f766e',
  '#7c2d12',
  '#4c1d95',
];

export const DEFAULT_SIDE_PORTAL_DOC_STYLE: SidePortalDocStyle = {
  primaryColor: '#1e3a5f',
  accentColor: '#c88a2b',
  fontFamily: SIDE_PORTAL_FONT_OPTIONS[0].value,
  logoDataUrl: null,
  matchedSourceName: null,
};

const THEME_COLOR_MAP: Readonly<Record<string, { primary: string; accent: string }>> = {
  gold: { primary: '#5c450e', accent: '#c88a2b' },
  sage: { primary: '#234733', accent: '#6b9a59' },
  ocean: { primary: '#1e3a5f', accent: '#3a7ca5' },
  coral: { primary: '#6e2b1c', accent: '#e07a5f' },
  lavender: { primary: '#3f2e56', accent: '#8b729c' },
};

const NEUTRAL_HEXES = new Set([
  '#ffffff',
  '#000000',
  '#f5f5f5',
  '#fafafa',
  '#efefef',
  '#eaeaea',
  '#111111',
  '#222222',
]);

function normalizeSixHex(candidate: unknown): string | null {
  if (typeof candidate !== 'string') return null;
  const trimmed = candidate.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(trimmed)) return null;
  return `#${trimmed.toLowerCase()}`;
}

function darkenHexForInk(hex: string, factor = 0.62): string {
  const clean = normalizeSixHex(hex);
  if (!clean) return DEFAULT_SIDE_PORTAL_DOC_STYLE.primaryColor;
  const r = parseInt(clean.substring(1, 3), 16);
  const g = parseInt(clean.substring(3, 5), 16);
  const b = parseInt(clean.substring(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum <= 0.48) return clean;
  const scale = (ch: number) =>
    Math.max(0, Math.min(255, Math.round(ch * factor)))
      .toString(16)
      .padStart(2, '0');
  return `#${scale(r)}${scale(g)}${scale(b)}`;
}

function resolveFontForPairing(fontPairing: unknown): string | null {
  if (typeof fontPairing !== 'string') return null;
  const key = fontPairing.trim().toLowerCase();
  if (key === 'manrope') return SIDE_PORTAL_FONT_OPTIONS[1].value;
  if (key === 'editorial') return SIDE_PORTAL_FONT_OPTIONS[2].value;
  if (key === 'modern') return SIDE_PORTAL_FONT_OPTIONS[6].value;
  return null;
}

/**
 * Resolves a nonprofit's stored brand identity (`appearance`, `theme_color`,
 * and `logo_url`) into its default report document style before local edits.
 */
export function resolveNonprofitDocStyle(
  nonprofit?: SidePortalNonprofitBrandInput | null,
): SidePortalDocStyle {
  if (!nonprofit) return DEFAULT_SIDE_PORTAL_DOC_STYLE;

  const appearance =
    nonprofit.appearance && typeof nonprofit.appearance === 'object'
      ? (nonprofit.appearance as Record<string, unknown>)
      : null;

  const appearanceHex = normalizeSixHex(appearance?.accentHex);
  const rawThemeHex = normalizeSixHex(nonprofit.theme_color);
  const presetKey =
    typeof nonprofit.theme_color === 'string' ? nonprofit.theme_color.trim().toLowerCase() : '';
  const preset = THEME_COLOR_MAP[presetKey] ?? null;

  let primaryColor = DEFAULT_SIDE_PORTAL_DOC_STYLE.primaryColor;
  let accentColor = DEFAULT_SIDE_PORTAL_DOC_STYLE.accentColor;

  if (appearanceHex) {
    primaryColor = darkenHexForInk(appearanceHex, 0.58);
    accentColor = appearanceHex;
  } else if (rawThemeHex) {
    primaryColor = darkenHexForInk(rawThemeHex, 0.58);
    accentColor = rawThemeHex;
  } else if (preset) {
    primaryColor = preset.primary;
    accentColor = preset.accent;
  }

  const fontFamily =
    resolveFontForPairing(appearance?.fontPairing) ?? DEFAULT_SIDE_PORTAL_DOC_STYLE.fontFamily;
  const logoDataUrl =
    typeof nonprofit.logo_url === 'string' && nonprofit.logo_url.trim().length > 0
      ? nonprofit.logo_url.trim()
      : null;

  return {
    primaryColor,
    accentColor,
    fontFamily,
    logoDataUrl,
    matchedSourceName: null,
  };
}

function storageKey(nonprofitId: string): string {
  return `ml_sp_doc_style_v1_${nonprofitId || 'default'}`;
}

export function loadOrgDocStyle(
  nonprofitId: string,
  nonprofit?: SidePortalNonprofitBrandInput | null,
): SidePortalDocStyle {
  const base = resolveNonprofitDocStyle(nonprofit);
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(storageKey(nonprofitId));
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SidePortalDocStyle>;
    return {
      primaryColor: normalizeSixHex(parsed.primaryColor) ?? base.primaryColor,
      accentColor: normalizeSixHex(parsed.accentColor) ?? base.accentColor,
      fontFamily:
        typeof parsed.fontFamily === 'string' && parsed.fontFamily.trim().length > 0
          ? parsed.fontFamily
          : base.fontFamily,
      logoDataUrl:
        typeof parsed.logoDataUrl === 'string' && parsed.logoDataUrl.trim().length > 0
          ? parsed.logoDataUrl
          : base.logoDataUrl,
      matchedSourceName:
        typeof parsed.matchedSourceName === 'string' ? parsed.matchedSourceName : null,
    };
  } catch {
    return base;
  }
}

export function saveOrgDocStyle(nonprofitId: string, style: SidePortalDocStyle): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(nonprofitId), JSON.stringify(style));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function rgbFloatsToHex(rStr: string, gStr: string, bStr: string): string | null {
  const r = Number.parseFloat(rStr);
  const g = Number.parseFloat(gStr);
  const b = Number.parseFloat(bStr);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
  if (r < 0 || r > 1 || g < 0 || g > 1 || b < 0 || b > 1) return null;
  const toByte = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

/**
 * Extracts brand palette and typography cues from an uploaded past report
 * (PDF content streams, DOCX OpenXML theme/style tags, HTML, or TXT) so
 * generated PDFs match the nonprofit's established report styling.
 */
export async function extractStyleFromUploadedReport(
  file: File,
  current: SidePortalDocStyle,
): Promise<SidePortalDocStyle> {
  let primary = current.primaryColor;
  let accent = current.accentColor;
  let font = current.fontFamily;

  try {
    const chunk = file.slice(0, 256 * 1024);
    const text =
      typeof chunk.text === 'function'
        ? await chunk.text()
        : await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => resolve('');
            reader.readAsText(chunk);
          });

    const candidates: string[] = [];
    for (const hex of text.match(/#[0-9a-fA-F]{6}\b/g) ?? []) {
      candidates.push(hex.toLowerCase());
    }
    for (const xmlMatch of text.matchAll(/\b(?:val|color)=["']([0-9a-fA-F]{6})["']/g)) {
      candidates.push(`#${xmlMatch[1].toLowerCase()}`);
    }
    for (const pdfRgb of text.matchAll(
      /\b(0(?:\.\d+)?|1(?:\.0+)?)\s+(0(?:\.\d+)?|1(?:\.0+)?)\s+(0(?:\.\d+)?|1(?:\.0+)?)\s+(?:rg|RG)\b/g,
    )) {
      const converted = rgbFloatsToHex(pdfRgb[1], pdfRgb[2], pdfRgb[3]);
      if (converted) candidates.push(converted);
    }

    const usable: string[] = [];
    for (const hex of candidates) {
      if (!NEUTRAL_HEXES.has(hex) && !usable.includes(hex)) {
        usable.push(hex);
      }
    }

    if (usable[0]) primary = usable[0];
    if (usable[1]) accent = usable[1];

    const normalizedText = text.toLowerCase().replace(/[-_]/g, ' ');
    for (const opt of SIDE_PORTAL_FONT_OPTIONS) {
      const token = opt.label.toLowerCase().split(' ')[0];
      if (token && normalizedText.includes(token)) {
        font = opt.value;
        break;
      }
    }
  } catch {
    // Keep current palette if binary file cannot be decoded.
  }

  return {
    ...current,
    primaryColor: primary,
    accentColor: accent,
    fontFamily: font,
    matchedSourceName: file.name,
  };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file as data URL.'));
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}
