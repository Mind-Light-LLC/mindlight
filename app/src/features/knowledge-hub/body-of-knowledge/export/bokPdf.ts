/**
 * PDF builder for the Body of Knowledge, over the same `BokSection[]` model as
 * the Markdown serializer, using the shared `pdfHelpers` primitives. Sections
 * with no facts are omitted, matching the Markdown export.
 */
import {
  addFooter,
  addPageHeader,
  checkPageBreak,
  createDoc,
  sectionHeader,
  triggerDownload,
  writeBlock,
} from '@lib/export/pdfHelpers';
import type { BokSection } from '../bokSections';

export interface BokPdfInput {
  orgName: string | null;
  aboutContent: string | null;
  sections: BokSection[];
  /** ISO timestamp stamped into the document subtitle. */
  generatedAt: string;
}

type PdfDoc = ReturnType<typeof createDoc>;

function provenanceNote(provenance: 'provided' | 'inferred' | null | undefined): string {
  if (provenance === 'provided') return ' (you told Phil)';
  if (provenance === 'inferred') return ' (Phil inferred this)';
  return '';
}

export function buildBokPdf(input: BokPdfInput): PdfDoc {
  const doc = createDoc('p');
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = addPageHeader(
    doc,
    input.orgName ? `${input.orgName}: Organizational Knowledge` : 'Organizational Knowledge',
    `Generated ${input.generatedAt} via mindlight.studio`,
    pageWidth,
  );

  const about = (input.aboutContent || '').trim();
  if (about) {
    y = sectionHeader(doc, y, 'About');
    y = writeBlock(doc, about, y);
    y += 4;
  }

  for (const section of input.sections) {
    if (section.facts.length === 0) continue;
    y = checkPageBreak(doc, y, 24);
    y = sectionHeader(doc, y, section.heading);
    for (const fact of section.facts) {
      const label = fact.label ? `${fact.label}: ` : '';
      y = writeBlock(doc, `- ${label}${fact.value}${provenanceNote(fact.provenance)}`, y);
      y += 1;
    }
    y += 3;
  }

  addFooter(doc, input.orgName || undefined);
  return doc;
}

/** Stable export filename (no spaces, safe for downloads). */
export function bokPdfFilename(orgName: string | null): string {
  const slug = (orgName || 'organization')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'organization'}-body-of-knowledge.pdf`;
}

/** Build and download the PDF in one step. */
export function downloadBokPdf(input: BokPdfInput): void {
  const doc = buildBokPdf(input);
  triggerDownload(doc.output('arraybuffer'), bokPdfFilename(input.orgName), 'application/pdf');
}
