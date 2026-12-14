import type { SavedReportRevision } from '@features/artifacts';
import type { Letterhead } from '@lib/export/reportStandards';

export type ReportDownloadFormat = 'pdf' | 'docx' | 'xlsx';

function download(blob: Blob, filename: string): void {
  if (!blob.size)
    throw new Error('The document could not be prepared. Keep the saved report and try again.');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

// Each exporter carries embedded fonts. They load on the click that needs them.
async function pdfExporter() {
  // eslint-disable-next-line no-restricted-syntax -- The PDF exporter and its fonts load only on preview or download.
  const module = await import('@lib/export/reportDocumentPDF');
  return module.exportReportPDF;
}

async function docxExporter() {
  // eslint-disable-next-line no-restricted-syntax -- The Word exporter and its fonts load only on download.
  const module = await import('@lib/export/reportDocumentDOCX');
  return module.exportReportDOCX;
}

async function xlsxExporter() {
  // eslint-disable-next-line no-restricted-syntax -- The spreadsheet library loads only on an Excel download.
  const module = await import('@lib/export/reportDocumentXLSX');
  return module.exportReportXLSX;
}

const exporters = { pdf: pdfExporter, docx: docxExporter, xlsx: xlsxExporter } as const;

/**
 * The letterhead is Settings > Report standards, derived once per workspace
 * by `letterheadFrom(nonprofit)` and handed through here so the preview and
 * every download print the same head, footer, page size and DRAFT mark.
 * Null prints as the document always did.
 */
export async function previewSavedReport(
  revision: SavedReportRevision,
  letterhead: Letterhead | null = null,
): Promise<{ blob: Blob }> {
  const result = await (await pdfExporter())(revision, letterhead);
  return { blob: result.blob };
}

export async function downloadSavedReport(
  revision: SavedReportRevision,
  format: ReportDownloadFormat,
  letterhead: Letterhead | null = null,
): Promise<void> {
  const result = await (await exporters[format]())(revision, letterhead);
  download(result.blob, result.filename);
}
