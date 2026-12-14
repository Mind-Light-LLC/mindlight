import type { SavedReportRevision } from '@features/artifacts';
import {
  assertReportTextSupported,
  loadReportFonts,
  verifyCapturedReportLogo,
  type ReportFontStyle,
} from '../reportAssets';
import type { Letterhead } from '../reportStandards';
import { buildReportContent } from './content';
import type { ReportContent, ReportParagraph, ReportRun } from './types';

export type ReportFonts = NonNullable<Awaited<ReturnType<typeof loadReportFonts>>['value']>;
export type ReportLogo = NonNullable<Awaited<ReturnType<typeof verifyCapturedReportLogo>>['value']>;
export interface PreparedReport {
  content: ReportContent;
  fonts: ReportFonts;
  logo: ReportLogo | null;
}
export const runStyle = (run: ReportRun): ReportFontStyle =>
  run.bold ? (run.italic ? 'bolditalic' : 'bold') : run.italic ? 'italic' : 'normal';
export function paragraphs(content: ReportContent): ReportParagraph[] {
  return content.blocks.flatMap((block) =>
    block.type === 'paragraph'
      ? [block]
      : block.rows.flatMap((row) =>
          row.cells.flatMap((cell) =>
            cell.paragraphs.map((p) => ({
              ...p,
              runs: p.runs.map((run) => ({ ...run, bold: run.bold || row.header })),
            })),
          ),
        ),
  );
}
export async function prepareReport(
  revision: SavedReportRevision,
  letterhead: Letterhead | null = null,
): Promise<PreparedReport> {
  const snapshot = structuredClone(revision);
  const content = buildReportContent(snapshot, letterhead);
  const brand = snapshot.doc.attrs.reporting.brand;
  if (
    brand.fontStatus !== 'fallback' ||
    content.theme.fontBody !== 'Liberation Sans' ||
    content.theme.fontHeading !== 'Liberation Sans'
  ) {
    throw new Error('Choose the supported Liberation Sans report font and save before exporting.');
  }
  if (brand.logo.state === 'unresolved')
    throw new Error(
      'Capture the organization logo or choose to omit it, then save before exporting.',
    );
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15_000);
  try {
    const [fontResult, logoResult] = await Promise.all([
      loadReportFonts(abort.signal),
      verifyCapturedReportLogo(brand.logo),
    ]);
    if (!fontResult.value) throw new Error(fontResult.issues.map((i) => i.message).join(' '));
    if (brand.logo.state === 'captured' && !logoResult.value)
      throw new Error(logoResult.issues.map((i) => i.message).join(' '));
    assertReportTextSupported('• 0123456789. Revision | Page of', fontResult.value, 'normal');
    for (const paragraph of paragraphs(content)) {
      for (const run of paragraph.runs) {
        if (run.text.includes('\t'))
          throw new Error('Replace tab characters with a table or spaces before exporting.');
        assertReportTextSupported(
          run.text,
          fontResult.value,
          runStyle({ ...run, bold: run.bold || Boolean(paragraph.heading) }),
        );
      }
    }
    return { content, fonts: fontResult.value, logo: logoResult.value };
  } finally {
    clearTimeout(timer);
  }
}
export function reportFilename(content: ReportContent, extension: 'pdf' | 'docx'): string {
  const title = [...`${content.theme.orgName} ${content.title}`]
    .map((character) => (character.charCodeAt(0) < 32 ? ' ' : character))
    .join('')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 100);
  return `${title || 'Report'}-r${content.revision.version}.${extension}`;
}
