/**
 * Pure `jsPDF` binary PDF builder for Side Portal nonprofit reports.
 * Supports all 6 nonprofit PDF archetypes (Board Financial Packages, Funder
 * Compliance Packets, Program Impact Sheets, Donor IRS 501(c)(3) Tax Receipts,
 * Campaign Gift Pyramids, and Field Sign-In Rosters) with zero Mind Light
 * watermark. No em dashes.
 */
import { jsPDF } from 'jspdf';
import type { SidePortalDocImage, SidePortalDocStyle } from './sidePortalDocStyle';
import { renderPdfBodyBlocks, type PdfRgbTuple } from './sidePortalPdfBlocks';

export interface SidePortalPdfBuildInput {
  orgName: string;
  title: string;
  body: string;
  style: SidePortalDocStyle;
  images: readonly SidePortalDocImage[];
  citations: readonly string[];
  orgSubtitle?: string | null;
}

function parseHexToRgb(hex: string | null | undefined, fallback: PdfRgbTuple): PdfRgbTuple {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    Number.parseInt(clean.substring(0, 2), 16),
    Number.parseInt(clean.substring(2, 4), 16),
    Number.parseInt(clean.substring(4, 6), 16),
  ] as const;
}

function tintTowardWhite(rgb: PdfRgbTuple, amount: number): PdfRgbTuple {
  const mix = (channel: number) => Math.round(channel + (255 - channel) * amount);
  return [mix(rgb[0]), mix(rgb[1]), mix(rgb[2])] as const;
}

export function resolvePdfFontName(fontFamily: string): 'times' | 'helvetica' {
  const lower = fontFamily.toLowerCase();
  if (
    (lower.includes('manrope') ||
      lower.includes('inter') ||
      lower.includes('dm sans') ||
      lower.includes('montserrat') ||
      lower.includes('sans-serif')) &&
    !lower.includes('playfair') &&
    !lower.includes('fraunces') &&
    !lower.includes('georgia') &&
    !lower.includes('merriweather') &&
    !lower.includes('lora')
  ) {
    return 'helvetica';
  }
  return 'times';
}

function detectDataUrlImageFormat(src: string): 'PNG' | 'JPEG' | null {
  if (/^data:image\/png/i.test(src)) return 'PNG';
  if (/^data:image\/jpe?g/i.test(src)) return 'JPEG';
  return null;
}

export function monogramForOrg(orgName: string): string {
  const words = orgName.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }
  return (orgName.trim().substring(0, 2) || 'NP').toUpperCase();
}

export function buildSidePortalDocPdfBytes(
  input: SidePortalPdfBuildInput,
): Uint8Array<ArrayBuffer> {
  const { orgName, title, body, style, images, citations, orgSubtitle } = input;
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 44;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 54;

  const primary = parseHexToRgb(style.primaryColor, [30, 58, 95]);
  const accent = parseHexToRgb(style.accentColor, [200, 138, 43]);
  const primaryTint = tintTowardWhite(primary, 0.93);
  const zebraTint = tintTowardWhite(primary, 0.965);
  const borderTint = tintTowardWhite(primary, 0.78);
  const ink: PdfRgbTuple = [20, 28, 42];
  const mutedInk: PdfRgbTuple = [92, 104, 122];
  const pdfFont = resolvePdfFontName(style.fontFamily);

  const splitWidth = Math.round(contentWidth * 0.74);
  doc.setFillColor(primary[0], primary[1], primary[2]);
  doc.rect(marginX, 32, splitWidth, 5, 'F');
  doc.setFillColor(accent[0], accent[1], accent[2]);
  doc.rect(marginX + splitWidth, 32, contentWidth - splitWidth, 5, 'F');

  let cursorY = 52;
  const logoSize = 36;
  let drewLogo = false;
  if (style.logoDataUrl) {
    const fmt = detectDataUrlImageFormat(style.logoDataUrl);
    if (fmt) {
      try {
        doc.addImage(style.logoDataUrl, fmt, marginX, cursorY, logoSize, logoSize);
        drewLogo = true;
      } catch {
        drewLogo = false;
      }
    }
  }
  if (!drewLogo) {
    doc.setFillColor(primary[0], primary[1], primary[2]);
    doc.roundedRect(marginX, cursorY, logoSize, logoSize, 6, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text(monogramForOrg(orgName), marginX + logoSize / 2, cursorY + 22, { align: 'center' });
  }

  const headerTextX = marginX + logoSize + 12;
  const dateText = new Date().toISOString().substring(0, 10);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(primary[0], primary[1], primary[2]);
  doc.text(orgName.toUpperCase(), headerTextX, cursorY + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
  doc.text(dateText, pageWidth - marginX, cursorY + 11, { align: 'right' });
  if (orgSubtitle && orgSubtitle.trim()) {
    doc.text(orgSubtitle.trim(), pageWidth - marginX, cursorY + 23, { align: 'right' });
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(17.5);
  doc.setTextColor(ink[0], ink[1], ink[2]);
  const titleLines = doc.splitTextToSize(
    title || 'Organization Report',
    contentWidth - 135,
  ) as string[];
  doc.text(titleLines, headerTextX, cursorY + 28);

  cursorY += Math.max(logoSize + 10, 22 + titleLines.length * 18);
  doc.setDrawColor(primary[0], primary[1], primary[2]);
  doc.setLineWidth(1.2);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 16;

  const ensureSpace = (neededPt: number) => {
    if (cursorY + neededPt <= bottomLimit) return;
    doc.addPage();
    doc.setFillColor(primary[0], primary[1], primary[2]);
    doc.rect(marginX, 28, contentWidth, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
    doc.text(orgName.toUpperCase(), marginX, 42);
    doc.text(title, pageWidth - marginX, 42, { align: 'right' });
    cursorY = 58;
  };

  for (const img of images) {
    const fmt = detectDataUrlImageFormat(img.src);
    if (!fmt) continue;
    ensureSpace(154);
    try {
      doc.setDrawColor(borderTint[0], borderTint[1], borderTint[2]);
      doc.setLineWidth(0.75);
      doc.addImage(img.src, fmt, marginX, cursorY, contentWidth, 132);
      doc.roundedRect(marginX, cursorY, contentWidth, 132, 5, 5, 'S');
      cursorY += 140;
      if (img.caption && img.caption.trim()) {
        doc.setFont(pdfFont, 'italic');
        doc.setFontSize(9);
        doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
        doc.text(img.caption.trim(), marginX, cursorY);
        cursorY += 14;
      }
    } catch {
      // Skip malformed image data URLs cleanly.
    }
  }

  renderPdfBodyBlocks(
    {
      doc,
      marginX,
      pageWidth,
      contentWidth,
      pdfFont,
      primary,
      accent,
      primaryTint,
      zebraTint,
      borderTint,
      ink,
      getY: () => cursorY,
      setY: (nextY) => {
        cursorY = nextY;
      },
      ensureSpace,
    },
    body,
  );

  const totalPages = doc.getNumberOfPages();
  const citationSummary = citations.length > 0 ? `Sources: ${citations.join(', ')}` : '';
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    const footerY = pageHeight - 28;
    doc.setDrawColor(borderTint[0], borderTint[1], borderTint[2]);
    doc.setLineWidth(0.6);
    doc.line(marginX, footerY - 10, pageWidth - marginX, footerY - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
    const leftFooter = citationSummary ? `${orgName}  |  ${citationSummary}` : orgName;
    doc.text(leftFooter.substring(0, 96), marginX, footerY);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, footerY, { align: 'right' });
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
