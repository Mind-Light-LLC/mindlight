import type { SavedReportRevision } from '@features/artifacts';
import type { Letterhead } from './reportStandards';
import { prepareReport, reportFilename } from './reportDocument/prepare';
import { renderReportPDF } from './reportDocument/pdf';
import type { ReportDownload } from './reportDocument/types';

export async function exportReportPDF(
  revision: SavedReportRevision,
  letterhead: Letterhead | null = null,
): Promise<ReportDownload> {
  const prepared = await prepareReport(revision, letterhead);
  return {
    blob: renderReportPDF(prepared),
    filename: reportFilename(prepared.content, 'pdf'),
    revision: prepared.content.revision,
    notices: prepared.content.notices,
  };
}
