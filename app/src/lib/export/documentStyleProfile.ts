/**
 * Organization document house style profile and funder RFP format overrides.
 * Pure module: no React, no DOM, no network.
 */

import {
  DOCUMENT_PAPER,
  isMindLightPlatformGold,
  normalizeHexColor,
  type Letterhead,
  type PageSize,
} from './reportStandards';

export type LogoAlignment = 'left' | 'center' | 'right' | 'none';
export type PageNumberStyle = 'page_x_of_y' | 'numeric_only' | 'omit_first_page' | 'none';
export type DocumentTableStyle = 'classic_accounting' | 'minimal_rules' | 'tinted_header';
export type DocumentProfileStatus = 'draft_review' | 'confirmed' | 'archived';

export interface DocumentMarginsPt {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DocumentTypography {
  headingFamily: string;
  bodyFamily: string;
  monoFamily: string;
  baseSizePt: number;
  lineHeight: number;
  paragraphSpacingPt: number;
  headingScale: [number, number, number];
}

export interface LetterheadLayout {
  logoAlignment: LogoAlignment;
  logoMaxWidthPt: number;
  logoMaxHeightPt: number;
  showFirstPageRule: boolean;
  runningHeaderOnSubsequentPages: boolean;
  pageNumberStyle: PageNumberStyle;
}

export interface DocumentPalette {
  paperHex: string;
  inkHex: string;
  mutedInkHex: string;
  ruleHex: string;
  /** Null by default (#14110b ink on #ffffff paper); never defaults to Mind Light gold. */
  accentHex: string | null;
}

export interface DocumentStyleProfile {
  pageSize: PageSize;
  marginsPt: DocumentMarginsPt;
  typography: DocumentTypography;
  letterheadLayout: LetterheadLayout;
  palette: DocumentPalette;
  tableStyle: DocumentTableStyle;
  zeroFingerprint: boolean;
}

export const STANDARD_GRANT_MARGIN_PT = 72;

export const DEFAULT_DOCUMENT_STYLE_PROFILE: DocumentStyleProfile = {
  pageSize: 'letter',
  marginsPt: { top: 72, right: 72, bottom: 72, left: 72 },
  typography: {
    headingFamily: 'Georgia',
    bodyFamily: 'Georgia',
    monoFamily: 'Courier New',
    baseSizePt: 11,
    lineHeight: 1.15,
    paragraphSpacingPt: 6,
    headingScale: [1.6, 1.3, 1.1],
  },
  letterheadLayout: {
    logoAlignment: 'left',
    logoMaxWidthPt: 120,
    logoMaxHeightPt: 48,
    showFirstPageRule: true,
    runningHeaderOnSubsequentPages: true,
    pageNumberStyle: 'page_x_of_y',
  },
  palette: {
    paperHex: DOCUMENT_PAPER.ground,
    inkHex: DOCUMENT_PAPER.ink,
    mutedInkHex: DOCUMENT_PAPER.caption,
    ruleHex: DOCUMENT_PAPER.neutralRule,
    accentHex: null,
  },
  tableStyle: 'classic_accounting',
  zeroFingerprint: true,
};

const PAGE_SIZES: readonly PageSize[] = ['letter', 'a4'];
const LOGO_ALIGNMENTS: readonly LogoAlignment[] = ['left', 'center', 'right', 'none'];
const PAGE_NUMBERS: readonly PageNumberStyle[] = [
  'page_x_of_y',
  'numeric_only',
  'omit_first_page',
  'none',
];
const TABLE_STYLES: readonly DocumentTableStyle[] = [
  'classic_accounting',
  'minimal_rules',
  'tinted_header',
];

const asRecord = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const clamp = (v: unknown, fb: number, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb;
const cleanText = (v: unknown, fb: string): string =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : fb;
const flag = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : fb);
const posNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function pickEnum<T extends string>(v: unknown, allowed: readonly T[], fb: T): T {
  const s = typeof v === 'string' ? (v.trim().toLowerCase() as T) : null;
  return s && allowed.includes(s) ? s : fb;
}

function parseScale(v: unknown, fb: [number, number, number]): [number, number, number] {
  return Array.isArray(v) && v.length === 3
    ? [clamp(v[0], fb[0], 1, 3.5), clamp(v[1], fb[1], 1, 3.5), clamp(v[2], fb[2], 1, 3.5)]
    : [...fb];
}

export interface ParseStyleProfileOptions {
  orgThemeColor?: unknown;
  confirmedBrandAccent?: boolean;
  defaultPageSize?: PageSize;
}

export function parseDocumentStyleProfile(
  tokens: unknown,
  options: ParseStyleProfileOptions = {},
): DocumentStyleProfile {
  const d = DEFAULT_DOCUMENT_STYLE_PROFILE;
  const root = asRecord(tokens);
  const m = asRecord(root?.marginsPt);
  const t = asRecord(root?.typography);
  const l = asRecord(root?.letterheadLayout);
  const p = asRecord(root?.palette);
  const explicitOrgHex = normalizeHexColor(options.orgThemeColor);
  const tokenAccent = normalizeHexColor(p?.accentHex);
  const usableTokenAccent =
    tokenAccent && (!isMindLightPlatformGold(tokenAccent) || Boolean(options.confirmedBrandAccent))
      ? tokenAccent
      : null;

  return {
    pageSize: pickEnum(root?.pageSize, PAGE_SIZES, options.defaultPageSize ?? d.pageSize),
    marginsPt: {
      top: clamp(m?.top, d.marginsPt.top, 18, 180),
      right: clamp(m?.right, d.marginsPt.right, 18, 180),
      bottom: clamp(m?.bottom, d.marginsPt.bottom, 18, 180),
      left: clamp(m?.left, d.marginsPt.left, 18, 180),
    },
    typography: {
      headingFamily: cleanText(t?.headingFamily, d.typography.headingFamily),
      bodyFamily: cleanText(t?.bodyFamily, d.typography.bodyFamily),
      monoFamily: cleanText(t?.monoFamily, d.typography.monoFamily),
      baseSizePt: clamp(t?.baseSizePt, d.typography.baseSizePt, 8, 24),
      lineHeight: clamp(t?.lineHeight, d.typography.lineHeight, 1, 3),
      paragraphSpacingPt: clamp(t?.paragraphSpacingPt, d.typography.paragraphSpacingPt, 0, 36),
      headingScale: parseScale(t?.headingScale, d.typography.headingScale),
    },
    letterheadLayout: {
      logoAlignment: pickEnum(l?.logoAlignment, LOGO_ALIGNMENTS, d.letterheadLayout.logoAlignment),
      logoMaxWidthPt: clamp(l?.logoMaxWidthPt, d.letterheadLayout.logoMaxWidthPt, 16, 360),
      logoMaxHeightPt: clamp(l?.logoMaxHeightPt, d.letterheadLayout.logoMaxHeightPt, 16, 180),
      showFirstPageRule: flag(l?.showFirstPageRule, d.letterheadLayout.showFirstPageRule),
      runningHeaderOnSubsequentPages: flag(
        l?.runningHeaderOnSubsequentPages,
        d.letterheadLayout.runningHeaderOnSubsequentPages,
      ),
      pageNumberStyle: pickEnum(
        l?.pageNumberStyle,
        PAGE_NUMBERS,
        d.letterheadLayout.pageNumberStyle,
      ),
    },
    palette: {
      paperHex: normalizeHexColor(p?.paperHex) ?? d.palette.paperHex,
      inkHex: normalizeHexColor(p?.inkHex) ?? d.palette.inkHex,
      mutedInkHex: normalizeHexColor(p?.mutedInkHex) ?? d.palette.mutedInkHex,
      ruleHex: normalizeHexColor(p?.ruleHex) ?? d.palette.ruleHex,
      accentHex: usableTokenAccent ?? explicitOrgHex,
    },
    tableStyle: pickEnum(root?.tableStyle, TABLE_STYLES, d.tableStyle),
    zeroFingerprint: flag(root?.zeroFingerprint, d.zeroFingerprint),
  };
}

export interface StoredDocumentProfileRecord {
  status?: unknown;
  style_tokens?: unknown;
  confirmed_at?: unknown;
}

export interface ResolveOrgStyleOptions {
  profile?: StoredDocumentProfileRecord | null;
  letterhead?: Pick<Letterhead, 'themeColor' | 'standards'> | null;
  orgThemeColor?: unknown;
  allowDraftPreview?: boolean;
}

export function resolveOrgDocumentStyleProfile(
  options: ResolveOrgStyleOptions = {},
): DocumentStyleProfile {
  const isConfirmed =
    options.profile?.status === 'confirmed' && Boolean(options.profile?.confirmed_at);
  const rawTokens =
    isConfirmed || Boolean(options.allowDraftPreview) ? options.profile?.style_tokens : null;
  return parseDocumentStyleProfile(rawTokens, {
    orgThemeColor: options.orgThemeColor ?? options.letterhead?.themeColor,
    confirmedBrandAccent: isConfirmed,
    defaultPageSize: options.letterhead?.standards.pageSize,
  });
}

export interface FunderFormatSpec {
  maxPages?: number | null;
  minFontPt?: number | null;
  requiredFontFamily?: string | null;
  minMarginPt?: number | null;
  lineSpacingFloor?: number | null;
  sectionWordLimits?: Record<string, number>;
}

export interface FunderFormatOverrideResult {
  style: DocumentStyleProfile;
  overrideNotes: string[];
  maxPages: number | null;
  sectionWordLimits: Record<string, number>;
}

export function applyFunderFormatOverrides(
  style: DocumentStyleProfile,
  spec: FunderFormatSpec | null | undefined,
): FunderFormatOverrideResult {
  const next: DocumentStyleProfile = {
    ...style,
    marginsPt: { ...style.marginsPt },
    typography: { ...style.typography, headingScale: [...style.typography.headingScale] },
    letterheadLayout: { ...style.letterheadLayout },
    palette: { ...style.palette },
  };
  const overrideNotes: string[] = [];
  if (!spec) return { style: next, overrideNotes, maxPages: null, sectionWordLimits: {} };

  if (typeof spec.requiredFontFamily === 'string' && spec.requiredFontFamily.trim()) {
    const req = spec.requiredFontFamily.trim();
    if (
      next.typography.bodyFamily.toLowerCase() !== req.toLowerCase() ||
      next.typography.headingFamily.toLowerCase() !== req.toLowerCase()
    ) {
      const prior = next.typography.bodyFamily;
      next.typography.headingFamily = req;
      next.typography.bodyFamily = req;
      overrideNotes.push(`Typeface set to ${req} per funder format requirement (was ${prior}).`);
    }
  }
  if (posNum(spec.minFontPt) && next.typography.baseSizePt < spec.minFontPt) {
    const prior = next.typography.baseSizePt;
    next.typography.baseSizePt = spec.minFontPt;
    overrideNotes.push(`Base font size raised from ${prior}pt to ${spec.minFontPt}pt.`);
  }
  if (posNum(spec.minMarginPt)) {
    const raised: string[] = [];
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      if (next.marginsPt[side] < spec.minMarginPt) {
        next.marginsPt[side] = spec.minMarginPt;
        raised.push(side);
      }
    }
    if (raised.length > 0) {
      overrideNotes.push(`Margins (${raised.join(', ')}) raised to ${spec.minMarginPt}pt minimum.`);
    }
  }
  if (posNum(spec.lineSpacingFloor) && next.typography.lineHeight < spec.lineSpacingFloor) {
    const prior = next.typography.lineHeight;
    next.typography.lineHeight = spec.lineSpacingFloor;
    overrideNotes.push(`Line spacing raised from ${prior} to ${spec.lineSpacingFloor}.`);
  }
  const maxPages = posNum(spec.maxPages) ? Math.floor(spec.maxPages) : null;
  const sectionWordLimits: Record<string, number> = {};
  for (const [k, v] of Object.entries(spec.sectionWordLimits ?? {})) {
    if (k.trim() && posNum(v)) sectionWordLimits[k.trim()] = Math.floor(v);
  }
  return { style: next, overrideNotes, maxPages, sectionWordLimits };
}
