/**
 * ===========================================================================
 * EXPORT SERVICE - PDF & CSV Helper Utilities
 * ===========================================================================
 *
 * Shared constants, formatters, and PDF primitives used by all export modules.
 * Shared by the receipt, compliance and funder report PDFs; the exportService
 * facade retired 2026-09-23 (T404).
 */

import { jsPDF } from 'jspdf';
import {
  DEFAULT_REPORT_STANDARDS,
  DOCUMENT_PAPER,
  isHexColor,
  letterheadFrom,
  type Letterhead,
  type LetterheadSource,
  type PageSize,
} from './reportStandards';
import { addVerificationSealFooter, drawDraftBadge, sha256HexSync } from './pdfVerificationSeal';

export { addVerificationSealFooter, sha256HexSync };

export type RGB = readonly [number, number, number];

export const GOLD: RGB = [212, 175, 55] as const;
export const DARK: RGB = [26, 26, 26] as const;
export const GRAY: RGB = [130, 130, 130] as const;
export const LIGHT_GRAY: RGB = [200, 200, 200] as const;
export const GREEN: RGB = [39, 174, 96] as const;
export const RED: RGB = [220, 53, 69] as const;
export const WHITE: RGB = [255, 255, 255] as const;
export const BG_LIGHT: RGB = [250, 250, 250] as const;

export const MARGIN = 20;

function inkOn(bg: RGB): RGB {
  const [r, g, b] = bg;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? DARK : WHITE;
}

function parseHexToRgb(hex: string | null | undefined): RGB | null {
  if (!isHexColor(hex)) return null;
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
}

export const fmt = (n: number | null | undefined): string => {
  if (n == null || Number.isNaN(n)) return '$0.00';
  return `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const fmtDate = (d: string | Date | null | undefined): string => {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

export const fmtDateShort = (d: string | Date | null | undefined): string => {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export type DocOrientation = 'l' | 'p' | 'portrait' | 'landscape';

/**
 * Create a jsPDF document. Defaults to US Letter (`letter`), respecting
 * `reportStandards.ts` `DEFAULT_REPORT_STANDARDS.pageSize`.
 */
export function createDoc(
  orientation: DocOrientation = 'p',
  pageSize: PageSize = DEFAULT_REPORT_STANDARDS.pageSize,
): jsPDF {
  return new jsPDF(orientation, 'mm', pageSize);
}

export interface LetterheadLogo {
  dataUrl: string;
  format: 'PNG' | 'JPEG' | 'WEBP';
  width: number;
  height: number;
}

export interface LetterheadOptions {
  accent?: RGB;
  logo?: LetterheadLogo | null;
  eyebrow?: string;
  serifTitle?: boolean;
}

export interface IssuerLetterheadOptions {
  letterhead?: Letterhead;
  source?: LetterheadSource | null;
  title: string;
  subtitle?: string | null;
  accent?: RGB;
  logo?: LetterheadLogo | null;
  attested?: boolean;
  serifTitle?: boolean;
}

function drawLogoBox(doc: jsPDF, logo: LetterheadLogo, rightX: number, topY: number): void {
  const boxW = 28;
  const boxH = 14;
  const ratio = logo.width / logo.height || 1;
  let w = boxW;
  let h = w / ratio;
  if (h > boxH) {
    h = boxH;
    w = h * ratio;
  }
  try {
    doc.addImage(logo.dataUrl, logo.format, rightX - w, topY, w, h);
  } catch {
    /* a bad image must never break the report */
  }
}

/**
 * Issuer-first document letterhead driven by `letterheadFrom()`.
 * Draws the org accent top rule, org logo, legal name, EIN and address line,
 * automatic DRAFT watermark until attested, document title, and bottom rule.
 */
export function addIssuerLetterhead(doc: jsPDF, opts: IssuerLetterheadOptions): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const letterhead = opts.letterhead ?? letterheadFrom(opts.source);
  const accent =
    opts.accent ??
    parseHexToRgb(letterhead.themeColor) ??
    parseHexToRgb(DOCUMENT_PAPER.fallbackAccent) ??
    GOLD;
  const showDraft = !opts.attested && letterhead.standards.footer.draftWatermark;

  doc.setFillColor(...accent);
  doc.rect(0, 0, pageWidth, 2.5, 'F');

  const rightX = pageWidth - MARGIN;
  if (showDraft) drawDraftBadge(doc, rightX, 10);
  if (opts.logo?.dataUrl) drawLogoBox(doc, opts.logo, rightX, showDraft ? 18 : 10);

  let y = 14;
  doc.setFontSize(11);
  doc.setTextColor(...DARK);
  doc.setFont('helvetica', 'bold');
  doc.text(letterhead.displayName, MARGIN, y);

  const identityParts = [
    letterhead.addressLine,
    letterhead.ein ? `EIN ${letterhead.ein}` : null,
  ].filter(Boolean);
  if (identityParts.length > 0) {
    y += 4.5;
    doc.setFontSize(7.5);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'normal');
    doc.text(identityParts.join('  ·  '), MARGIN, y, { maxWidth: pageWidth - MARGIN * 2 - 34 });
  }

  const contactParts = [letterhead.phone, letterhead.website].filter(Boolean);
  if (contactParts.length > 0) {
    y += 4;
    doc.setFontSize(7.5);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'normal');
    doc.text(contactParts.join('  ·  '), MARGIN, y, { maxWidth: pageWidth - MARGIN * 2 - 34 });
  }

  y = Math.max(y + 8, 28);
  doc.setFontSize(19);
  doc.setTextColor(...DARK);
  doc.setFont(opts.serifTitle === false ? 'helvetica' : 'times', 'bold');
  doc.text(opts.title, MARGIN, y);

  if (opts.subtitle) {
    y += 6.5;
    doc.setFontSize(9);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'normal');
    doc.text(opts.subtitle, MARGIN, y);
  }

  y += 4.5;
  addLine(doc, y, accent, pageWidth);
  return y + 6;
}

/** Legacy branded document letterhead kept for backwards compatibility. */
export function addPageHeader(
  doc: jsPDF,
  title: string,
  subtitle: string | null | undefined,
  pageWidth: number,
  opts: LetterheadOptions = {},
): number {
  const accent = opts.accent || GOLD;
  const eyebrow = opts.eyebrow ?? 'MIND LIGHT PLATFORM';

  doc.setFillColor(...DARK);
  doc.rect(0, 0, pageWidth, 3.5, 'F');
  doc.setFillColor(...accent);
  doc.rect(MARGIN, 12, 35, 1.2, 'F');
  if (opts.logo?.dataUrl) drawLogoBox(doc, opts.logo, pageWidth - MARGIN, 12);

  let y = 20;
  doc.setFontSize(7);
  doc.setTextColor(...GRAY);
  doc.setFont('helvetica', 'normal');
  if (eyebrow) doc.text(eyebrow, MARGIN, y);

  y += 8;
  doc.setFontSize(20);
  doc.setTextColor(...DARK);
  doc.setFont(opts.serifTitle ? 'times' : 'helvetica', 'bold');
  doc.text(title, MARGIN, y);

  if (subtitle) {
    y += 7;
    doc.setFontSize(9);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'normal');
    doc.text(subtitle, MARGIN, y);
  }

  y += 4;
  addLine(doc, y, accent, pageWidth);
  return y + 6;
}

export function addLine(
  doc: jsPDF,
  yPos: number,
  color: RGB = LIGHT_GRAY,
  pageWidth?: number,
): void {
  const pw = pageWidth || doc.internal.pageSize.getWidth();
  doc.setDrawColor(...color);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, yPos, pw - MARGIN, yPos);
}

export function addFooter(doc: jsPDF, orgName?: string): void {
  addVerificationSealFooter(doc, { orgName });
}

export function checkPageBreak(doc: jsPDF, y: number, needed: number, margin = MARGIN): number {
  if (y + needed > doc.internal.pageSize.getHeight() - 22) {
    doc.addPage();
    return margin + 5;
  }
  return y;
}

export function writeBlock(
  doc: jsPDF,
  text: string,
  y: number,
  fontSize = 9,
  color: RGB = [60, 60, 60],
  lineHeight = 5,
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN * 2;
  doc.setFontSize(fontSize);
  doc.setTextColor(...color);
  const lines = doc.splitTextToSize(text, contentWidth) as string[];
  lines.forEach((line) => {
    y = checkPageBreak(doc, y, lineHeight + 2);
    doc.text(line, MARGIN, y);
    y += lineHeight;
  });
  return y;
}

export function sectionHeader(doc: jsPDF, y: number, title: string, accent?: RGB): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  y = checkPageBreak(doc, y, 20);
  addLine(doc, y, accent ? accent : LIGHT_GRAY, pageWidth);
  y += 7;
  if (accent) {
    doc.setFillColor(...accent);
    doc.rect(MARGIN, y - 3.4, 2, 4, 'F');
  }
  doc.setFontSize(11);
  doc.setTextColor(...DARK);
  doc.setFont(accent ? 'times' : 'helvetica', 'bold');
  doc.text(title, accent ? MARGIN + 4.5 : MARGIN, y);
  y += 8;
  doc.setFont('helvetica', 'normal');
  return y;
}

export interface TableColumn {
  label: string;
  x: number;
}

export function tableHeader(
  doc: jsPDF,
  y: number,
  columns: readonly TableColumn[],
  pageWidth: number,
  accent?: RGB,
): number {
  if (accent) {
    doc.setFillColor(...accent);
  } else {
    doc.setFillColor(245, 245, 245);
  }
  doc.rect(MARGIN, y - 3.5, pageWidth - MARGIN * 2, 7, 'F');
  doc.setFontSize(7);
  doc.setTextColor(...(accent ? inkOn(accent) : ([100, 100, 100] as RGB)));
  doc.setFont('helvetica', 'bold');
  columns.forEach((col) => {
    doc.text(col.label, col.x, y);
  });
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(50, 50, 50);
  return y;
}

export function triggerDownload(content: BlobPart, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
