import * as XLSX from 'xlsx';
import type { SavedReportRevision } from '@features/artifacts';
import { reportFilename } from './reportDocument/prepare';
import { buildReportContent } from './reportDocument/content';
import type { ReportDownload } from './reportDocument/types';
import type { Letterhead } from './reportStandards';
import { reportWorkbookSheets } from './reportWorkbook';

/**
 * The Excel export of a saved report: the sheets `reportWorkbookSheets`
 * derives, written with the spreadsheet library the grants workspace already
 * uses. Loaded on the click that needs it, like the PDF and Word exporters.
 * The content pass runs first so an invalid or forged revision is refused the
 * same way the document formats refuse it.
 */
export async function exportReportXLSX(
  revision: SavedReportRevision,
  letterhead: Letterhead | null = null,
): Promise<ReportDownload> {
  const content = buildReportContent(structuredClone(revision), letterhead);
  const workbook = XLSX.utils.book_new();
  for (const sheet of reportWorkbookSheets(revision, letterhead))
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name);
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return {
    blob: new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    // Same naming rule as the PDF and Word downloads; that helper is typed for those two.
    filename: reportFilename(content, 'pdf').replace(/\.pdf$/, '.xlsx'),
    revision: content.revision,
    notices: content.notices,
  };
}
