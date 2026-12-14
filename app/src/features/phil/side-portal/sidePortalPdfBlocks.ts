/**
 * Block-level `jsPDF` renderers (multi-column pipe tables, attestation callout
 * boxes, section headings, KPI & vector progress meters, bullet lists, and
 * paragraphs) for `sidePortalPdfBuilder.ts`. No em dashes.
 */
import type { jsPDF } from 'jspdf';

export type PdfRgbTuple = readonly [number, number, number];

export interface PdfBlockRenderContext {
  doc: jsPDF;
  marginX: number;
  pageWidth: number;
  contentWidth: number;
  pdfFont: 'times' | 'helvetica';
  primary: PdfRgbTuple;
  accent: PdfRgbTuple;
  primaryTint: PdfRgbTuple;
  zebraTint: PdfRgbTuple;
  borderTint: PdfRgbTuple;
  ink: PdfRgbTuple;
  getY: () => number;
  setY: (nextY: number) => void;
  ensureSpace: (neededPt: number) => void;
}

export function parsePipeRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

export function isNumericCell(value: string): boolean {
  return /^[-+$]?[\d,]+(?:\.\d+)?%?$/.test(value.trim());
}

function renderPipeTable(ctx: PdfBlockRenderContext, lines: readonly string[]): boolean {
  const parsedRows = lines.filter((l) => !/^\|?[\s:-]+\|[\s|:-]*$/.test(l)).map(parsePipeRow);
  if (parsedRows.length === 0) return false;

  const {
    doc,
    marginX,
    pageWidth,
    contentWidth,
    pdfFont,
    primary,
    primaryTint,
    zebraTint,
    borderTint,
    ink,
  } = ctx;
  const headers = parsedRows[0];
  const colCount = Math.max(1, headers.length);
  const firstColWidth =
    colCount > 2 ? Math.round(contentWidth * 0.36) : Math.round(contentWidth * 0.5);
  const otherColWidth = Math.floor((contentWidth - firstColWidth) / Math.max(1, colCount - 1));
  const colX = (idx: number) =>
    idx === 0 ? marginX : marginX + firstColWidth + (idx - 1) * otherColWidth;
  const colW = (idx: number) => (idx === 0 ? firstColWidth : otherColWidth);

  ctx.ensureSpace(26);
  let y = ctx.getY();
  doc.setFillColor(primary[0], primary[1], primary[2]);
  doc.roundedRect(marginX, y - 11, contentWidth, 20, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  headers.forEach((h, idx) => {
    const rightAlign = idx > 0 && parsedRows.slice(1).some((r) => isNumericCell(r[idx] ?? ''));
    const x = rightAlign ? colX(idx) + colW(idx) - 8 : colX(idx) + 8;
    doc.text(h.substring(0, 32), x, y + 2, { align: rightAlign ? 'right' : 'left' });
  });
  ctx.setY(y + 20);

  parsedRows.slice(1).forEach((row, rIdx) => {
    ctx.ensureSpace(20);
    y = ctx.getY();
    const isTotal = /^(total|net|subtotal)\b/i.test(row[0] ?? '');
    if (isTotal) {
      doc.setFillColor(primaryTint[0], primaryTint[1], primaryTint[2]);
      doc.rect(marginX, y - 11, contentWidth, 19, 'F');
    } else if (rIdx % 2 === 1) {
      doc.setFillColor(zebraTint[0], zebraTint[1], zebraTint[2]);
      doc.rect(marginX, y - 11, contentWidth, 19, 'F');
    }
    doc.setDrawColor(borderTint[0], borderTint[1], borderTint[2]);
    doc.setLineWidth(0.4);
    doc.line(marginX, y + 8, pageWidth - marginX, y + 8);

    doc.setFont(pdfFont, isTotal ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    headers.forEach((_, idx) => {
      const cell = row[idx] ?? '';
      const rightAlign = idx > 0 && isNumericCell(cell);
      const x = rightAlign ? colX(idx) + colW(idx) - 8 : colX(idx) + 8;
      doc.text(cell.substring(0, 42), x, y + 2, { align: rightAlign ? 'right' : 'left' });
    });
    ctx.setY(y + 19);
  });
  ctx.setY(ctx.getY() + 8);
  return true;
}

export function renderPdfBodyBlocks(ctx: PdfBlockRenderContext, body: string): void {
  const {
    doc,
    marginX,
    pageWidth,
    contentWidth,
    pdfFont,
    primary,
    accent,
    primaryTint,
    borderTint,
    ink,
  } = ctx;
  const blocks = body
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    if (lines.length >= 2 && lines.every((l) => l.includes('|')) && renderPipeTable(ctx, lines)) {
      continue;
    }

    if (lines.every((l) => l.startsWith('>'))) {
      const quoteText = lines.map((l) => l.replace(/^>\s?/, '')).join(' ');
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(9.5);
      const wrapped = doc.splitTextToSize(quoteText, contentWidth - 26) as string[];
      const boxHeight = wrapped.length * 14 + 14;
      ctx.ensureSpace(boxHeight + 8);
      const y = ctx.getY();
      doc.setFillColor(primaryTint[0], primaryTint[1], primaryTint[2]);
      doc.setDrawColor(borderTint[0], borderTint[1], borderTint[2]);
      doc.roundedRect(marginX, y - 10, contentWidth, boxHeight, 4, 4, 'FD');
      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.rect(marginX, y - 10, 4, boxHeight, 'F');
      doc.setTextColor(ink[0], ink[1], ink[2]);
      doc.text(wrapped, marginX + 14, y + 2);
      ctx.setY(y + boxHeight + 8);
      continue;
    }

    if (
      lines.length === 1 &&
      (/^#{1,3}\s+/.test(lines[0]) ||
        (/^[A-Z0-9][A-Z0-9\s&/,.-]{3,60}:?$/.test(lines[0]) && !lines[0].includes('$')))
    ) {
      const headingText = lines[0].replace(/^#{1,3}\s+/, '').replace(/:$/, '');
      ctx.ensureSpace(28);
      const y = ctx.getY() + 3;
      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.rect(marginX, y - 9, 3.5, 13, 'F');
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(primary[0], primary[1], primary[2]);
      doc.text(headingText, marginX + 10, y + 1);
      ctx.setY(y + 15);
      continue;
    }

    const isKpiList =
      lines.length >= 2 &&
      lines.every((l) => /^(-|\*)?\s*[^:]{2,46}:\s+\S+/.test(l)) &&
      lines.some((l) => /[$%\d]/.test(l));

    if (isKpiList) {
      for (const line of lines) {
        const cleaned = line.replace(/^(-|\*)\s*/, '');
        const sep = cleaned.indexOf(':');
        const label = cleaned.substring(0, sep).trim();
        const value = cleaned.substring(sep + 1).trim();
        const pctMatch = value.match(/(\d{1,3})%/);
        const pct = pctMatch ? Math.min(100, Math.max(0, Number.parseInt(pctMatch[1], 10))) : null;
        const rowH = pct !== null ? 28 : 22;

        ctx.ensureSpace(rowH + 5);
        const y = ctx.getY();
        doc.setFillColor(primaryTint[0], primaryTint[1], primaryTint[2]);
        doc.setDrawColor(borderTint[0], borderTint[1], borderTint[2]);
        doc.roundedRect(marginX, y - 10, contentWidth, rowH, 4, 4, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(primary[0], primary[1], primary[2]);
        doc.text(label, marginX + 10, y + 3);
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(ink[0], ink[1], ink[2]);
        doc.text(value, pageWidth - marginX - 10, y + 3, { align: 'right' });

        if (pct !== null) {
          const trackW = contentWidth - 20;
          const fillW = Math.round((trackW * pct) / 100);
          doc.setFillColor(borderTint[0], borderTint[1], borderTint[2]);
          doc.roundedRect(marginX + 10, y + 9, trackW, 4, 2, 2, 'F');
          if (fillW > 0) {
            doc.setFillColor(primary[0], primary[1], primary[2]);
            doc.roundedRect(marginX + 10, y + 9, fillW, 4, 2, 2, 'F');
          }
        }
        ctx.setY(y + rowH + 5);
      }
      ctx.setY(ctx.getY() + 3);
      continue;
    }

    if (lines.every((l) => l.startsWith('- ') || l.startsWith('* '))) {
      for (const item of lines) {
        const text = item.substring(2).trim();
        doc.setFont(pdfFont, 'normal');
        doc.setFontSize(10.2);
        const wrapped = doc.splitTextToSize(text, contentWidth - 16) as string[];
        ctx.ensureSpace(wrapped.length * 14.5 + 5);
        const y = ctx.getY();
        doc.setFillColor(accent[0], accent[1], accent[2]);
        doc.circle(marginX + 5, y - 3.5, 2.1, 'F');
        doc.setTextColor(ink[0], ink[1], ink[2]);
        doc.text(wrapped, marginX + 14, y);
        ctx.setY(y + wrapped.length * 14.5 + 3.5);
      }
      ctx.setY(ctx.getY() + 4);
      continue;
    }

    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(10.2);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    const wrapped = doc.splitTextToSize(block, contentWidth) as string[];
    for (const line of wrapped) {
      ctx.ensureSpace(15.5);
      const y = ctx.getY();
      doc.text(line, marginX, y);
      ctx.setY(y + 15);
    }
    ctx.setY(ctx.getY() + 6);
  }
}
