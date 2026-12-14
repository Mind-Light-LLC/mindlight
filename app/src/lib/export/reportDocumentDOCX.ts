import type { SavedReportRevision } from '@features/artifacts';
import type { Letterhead } from './reportStandards';
import { prepareReport, reportFilename } from './reportDocument/prepare';
import { renderReportDOCX } from './reportDocument/docx';
import type { ReportDownload } from './reportDocument/types';

export async function exportReportDOCX(
  revision: SavedReportRevision,
  letterhead: Letterhead | null = null,
): Promise<ReportDownload> {
  const prepared = await prepareReport(revision, letterhead);
  const blob = await renderReportDOCX(prepared);
  return {
    blob,
    filename: reportFilename(prepared.content, 'docx'),
    revision: prepared.content.revision,
    notices: prepared.content.notices,
  };
}
