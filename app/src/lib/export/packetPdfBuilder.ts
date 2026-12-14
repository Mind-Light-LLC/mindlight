import type { jsPDF } from 'jspdf';
import {
  compilePacketToAst,
  stampZeroFingerprintPdfFooter,
  type CanonicalDocument,
  type CanonicalDocumentArchetype,
} from '@lib/documentAst';
import { DOCUMENT_PAPER, isHexColor, type Letterhead } from './reportStandards';
import {
  DARK,
  GRAY,
  MARGIN,
  RED,
  addIssuerLetterhead,
  addLine,
  addVerificationSealFooter,
  checkPageBreak,
  createDoc,
  sectionHeader,
  sha256HexSync,
  writeBlock,
  type LetterheadLogo,
  type RGB,
} from './pdfHelpers';
import { hexToRgb } from './pdfBranding';

export interface PacketPreviewRow {
  label: string;
  /** Null prints "Not recorded" rather than zero or blank. */
  value: string | null;
  note?: string;
}

export interface PacketPreviewSection {
  id: string;
  heading: string;
  rows?: readonly PacketPreviewRow[];
  body?: string | null;
  emptyNote?: string;
}

export interface PacketPreviewMetadata {
  label: string;
  value: string;
}

export const PACKET_NOT_RECORDED = 'Not recorded';

export function resolvePacketAccentHex(letterhead: Letterhead, zeroFingerprint = false): string {
  if (isHexColor(letterhead.themeColor)) {
    return letterhead.themeColor.startsWith('#')
      ? letterhead.themeColor
      : `#${letterhead.themeColor}`;
  }
  return zeroFingerprint ? DOCUMENT_PAPER.ink : DOCUMENT_PAPER.fallbackAccent;
}

export function defaultPacketFilename(orgName: string, title: string): string {
  const clean = (s: string) =>
    s
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Document';
  return `${clean(orgName)}_${clean(title)}.pdf`;
}

/** Deterministic SHA-256 verification digest shared between preview and PDF binary. */
export function computePacketVerificationHash(
  letterhead: Letterhead,
  title: string,
  subtitle: string | null | undefined,
  metadata: readonly PacketPreviewMetadata[],
  blockedLabels: readonly string[],
  sections: readonly PacketPreviewSection[],
): string {
  return sha256HexSync(
    JSON.stringify({
      org: letterhead.displayName,
      ein: letterhead.ein,
      title,
      subtitle: subtitle ?? null,
      metadata,
      blockedLabels,
      sections,
    }),
  );
}

export interface BuildPacketPdfOptions {
  letterhead: Letterhead;
  title: string;
  subtitle?: string | null;
  metadata?: readonly PacketPreviewMetadata[];
  blockedLabels?: readonly string[];
  sections: readonly PacketPreviewSection[];
  logo?: LetterheadLogo | null;
  attested?: boolean;
  sha256?: string;
  /** Clean external correspondence mode: suppresses red software error boxes and Mind Light seal footer. */
  zeroFingerprint?: boolean;
  archetype?: CanonicalDocumentArchetype;
  preparedDate?: string;
}

/** Compile packet sections and issuer letterhead directly into CanonicalDocument v1. */
export function compilePacketCanonicalDocument(opts: BuildPacketPdfOptions): CanonicalDocument {
  return compilePacketToAst(opts.sections, opts.letterhead, {
    title: opts.title,
    subtitle: opts.subtitle ?? null,
    preparedDate: opts.preparedDate,
    archetype: opts.archetype,
    metadata: opts.metadata,
    blockedLabels: opts.blockedLabels,
    zeroFingerprint: opts.zeroFingerprint ?? true,
    attested: opts.attested,
  });
}

/** Build the matching US-Letter (or configured A4) jsPDF binary for a PacketPreviewSheet. */
export function buildPacketPdf(opts: BuildPacketPdfOptions): jsPDF {
  const { letterhead, title, subtitle, sections, logo, attested } = opts;
  const zeroFingerprint = opts.zeroFingerprint === true;
  const metadata = opts.metadata ?? [];
  const blockedLabels = opts.blockedLabels ?? [];
  const doc = createDoc('p', letterhead.standards.pageSize);
  const pageWidth = doc.internal.pageSize.getWidth();
  const accentHex = resolvePacketAccentHex(letterhead, zeroFingerprint);
  const accentRgb: RGB | undefined = hexToRgb(accentHex) ?? undefined;

  let y = addIssuerLetterhead(doc, {
    letterhead,
    title,
    subtitle: subtitle ?? null,
    accent: accentRgb,
    logo: logo ?? null,
    attested: attested ?? zeroFingerprint,
    serifTitle: true,
  });

  if (metadata.length > 0) {
    doc.setFontSize(8);
    doc.setTextColor(...GRAY);
    metadata.forEach((item) => {
      y = checkPageBreak(doc, y, 6);
      doc.text(`${item.label}: ${item.value}`, MARGIN, y);
      y += 4.8;
    });
    y += 3;
  }

  if (!zeroFingerprint && blockedLabels.length > 0) {
    y = checkPageBreak(doc, y, 16 + blockedLabels.length * 5);
    const height = 10 + blockedLabels.length * 5;
    doc.setFillColor(253, 246, 246);
    doc.rect(MARGIN, y - 4, pageWidth - MARGIN * 2, height, 'F');
    doc.setFontSize(8);
    doc.setTextColor(...RED);
    doc.setFont('helvetica', 'bold');
    doc.text('This report has figures it cannot support', MARGIN + 3, y + 2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(90, 60, 60);
    let inner = y + 7;
    blockedLabels.forEach((label) => {
      doc.text(`${PACKET_NOT_RECORDED}: ${label}`, MARGIN + 3, inner);
      inner += 5;
    });
    y += height + 5;
  }

  sections.forEach((section) => {
    y = sectionHeader(doc, y, section.heading.toUpperCase(), accentRgb);
    if (section.rows && section.rows.length > 0) {
      section.rows.forEach((row) => {
        y = checkPageBreak(doc, y, row.note ? 11 : 7);
        doc.setFontSize(9);
        doc.setTextColor(...DARK);
        doc.text(row.label, MARGIN, y, { maxWidth: pageWidth - MARGIN * 2 - 48 });
        const displayValue = row.value ?? PACKET_NOT_RECORDED;
        doc.setTextColor(...(row.value === null ? GRAY : DARK));
        doc.text(displayValue, pageWidth - MARGIN, y, { align: 'right' });
        y += 5;
        if (row.note) {
          doc.setFontSize(7.5);
          doc.setTextColor(...GRAY);
          doc.text(row.note, MARGIN, y, { maxWidth: pageWidth - MARGIN * 2 });
          y += 4.5;
        }
      });
      y += 3;
    } else if (section.body) {
      y = writeBlock(doc, section.body, y, 9, [50, 50, 50]);
      y += 3;
    } else if (section.emptyNote) {
      y = writeBlock(doc, section.emptyNote, y, 9, GRAY);
      y += 3;
    }
  });

  if (zeroFingerprint) {
    stampZeroFingerprintPdfFooter(doc, letterhead, addLine);
  } else {
    const resolvedSha256 =
      opts.sha256 ??
      computePacketVerificationHash(letterhead, title, subtitle, metadata, blockedLabels, sections);
    addVerificationSealFooter(doc, {
      letterhead,
      orgName: letterhead.displayName,
      sha256: resolvedSha256,
      attested,
    });
  }

  return doc;
}
