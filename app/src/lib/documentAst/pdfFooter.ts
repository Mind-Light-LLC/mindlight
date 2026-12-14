import type { jsPDF } from 'jspdf';
import { isHexColor, type Letterhead } from '@lib/export/reportStandards';

export type PdfRgbTuple = readonly [number, number, number];

const FOOTER_MARGIN = 20;
const FOOTER_GRAY: PdfRgbTuple = [130, 130, 130];

/** Parse an explicit `#rgb` / `#rrggbb` color string into an RGB tuple, or null if absent/invalid. */
export function parseHexColorToRgb(hex: string | null | undefined): PdfRgbTuple | null {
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

/**
 * Stamp a clean, zero-fingerprint organization footer (issuer footer lines and
 * optional page numbers, with zero Mind Light branding or SHA-256 metadata).
 */
export function stampZeroFingerprintPdfFooter(
  doc: jsPDF,
  letterhead: Letterhead,
  drawRule: (doc: jsPDF, y: number, color?: PdfRgbTuple, pageWidth?: number) => void,
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const canPaginate =
    typeof doc.getNumberOfPages === 'function' && typeof doc.setPage === 'function';
  const totalPages = canPaginate ? doc.getNumberOfPages() : 1;
  const footerLine = letterhead.footerLines.join('  ·  ') || letterhead.displayName;

  for (let i = 1; i <= totalPages; i++) {
    if (canPaginate) doc.setPage(i);
    drawRule(doc, pageHeight - 16, undefined, pageWidth);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...FOOTER_GRAY);
    if (footerLine) {
      doc.text(footerLine, FOOTER_MARGIN, pageHeight - 11, {
        maxWidth: pageWidth - FOOTER_MARGIN * 2 - 28,
      });
    }
    if (letterhead.standards.footer.pageNumbers) {
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - FOOTER_MARGIN, pageHeight - 11, {
        align: 'right',
      });
    }
  }
}
