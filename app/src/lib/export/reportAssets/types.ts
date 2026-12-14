import type { ReportMetadata } from '@features/artifacts';

export type AssetIssueCode =
  | 'FONT_FALLBACK'
  | 'LOGO_MISSING'
  | 'LOGO_UNRESOLVED'
  | 'LOGO_TYPE'
  | 'LOGO_SIZE'
  | 'LOGO_DIMENSIONS'
  | 'LOGO_INVALID'
  | 'LOGO_DIGEST'
  | 'LOGO_DECODE'
  | 'ASSET_CRYPTO_UNAVAILABLE'
  | 'FONT_LOAD'
  | 'FONT_DIGEST'
  | 'FONT_INVALID'
  | 'ASSET_ABORTED';
export interface AssetIssue {
  code: AssetIssueCode;
  message: string;
}
export interface AssetResult<T> {
  value: T | null;
  issues: AssetIssue[];
}
export interface CapturedBrandResult {
  brand: ReportMetadata['brand'];
  issues: AssetIssue[];
}
export interface VerifiedLogo {
  readonly mime: 'image/png' | 'image/jpeg';
  readonly bytes: Uint8Array;
  readonly sha256: string;
  readonly width: number;
  readonly height: number;
}
export type ReportFontStyle = 'normal' | 'bold' | 'italic' | 'bolditalic';
export interface ReportFontFace {
  readonly bytes: Uint8Array;
  readonly sha256: string;
  readonly cmap: Readonly<Record<number, number>>;
}
export interface ReportFontSet {
  readonly family: 'Liberation Sans';
  readonly faces: Readonly<Record<ReportFontStyle, ReportFontFace>>;
}
export type UnsupportedTextReason = 'unmapped' | 'supplementary' | 'combining' | 'rtl' | 'shaping';
