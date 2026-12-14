import type { Letterhead } from '@lib/export/reportStandards';
import type { ReportSnapshot, SavedReportRevision } from '../reporting/types';

/** The files a saved version can leave as. */
export type ReportExportFormat = 'pdf' | 'docx' | 'xlsx';

export interface ReportSaveRequest {
  revision: SavedReportRevision;
  doc: ReportSnapshot;
  requestId: string;
  action: 'save' | 'refresh' | 'review';
}
export interface ReportEditorProps {
  revision: SavedReportRevision;
  onSave(input: ReportSaveRequest): Promise<SavedReportRevision>;
  onExport(revision: SavedReportRevision, format: ReportExportFormat): Promise<void>;
  onPreview(revision: SavedReportRevision): Promise<{ blob: Blob }>;
  /** Report standards the exports print with; the drawer reads its marks from here. */
  letterhead?: Letterhead | null;
  onRevisionChange?(revision: SavedReportRevision): void;
  onDirtyChange?(dirty: boolean): void;
  onRefresh?(): Promise<ReportSnapshot>;
  onReload?(): Promise<SavedReportRevision>;
}
export class ReportEditorSaveError extends Error {
  constructor(
    readonly code: 'conflict' | 'forbidden' | 'unavailable' | 'invalid' | 'retry' | 'missing',
    message: string,
  ) {
    super(message);
    this.name = 'ReportEditorSaveError';
  }
}
