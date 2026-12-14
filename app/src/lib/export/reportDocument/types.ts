import type { DocumentTheme, SavedReportRevision } from '@features/artifacts';

export interface ReportRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  link?: string;
}
export interface ReportParagraph {
  type: 'paragraph';
  runs: ReportRun[];
  heading?: 1 | 2 | 3;
  align?: 'left' | 'center' | 'right';
  indent?: number;
  list?: { id: string; kind: 'ordered' | 'bullet'; level: number; start: number; index: number };
}
export interface ReportTable {
  type: 'table';
  rows: { header: boolean; cells: { paragraphs: ReportParagraph[] }[] }[];
}
export type ReportBlock = ReportParagraph | ReportTable;
export interface ReportContent {
  revision: Omit<SavedReportRevision, 'doc'>;
  theme: DocumentTheme;
  title: string;
  blocks: ReportBlock[];
  notices: string[];
  /** From Report standards; Letter when no letterhead was supplied. */
  page: 'letter' | 'a4';
  /** "DRAFT" on every page: the standard asks for it and the revision is not reviewed. */
  draftMark: boolean;
  /** Page numbers and the organization name on every page, per the standard. */
  pageNumbers: boolean;
}
export interface ReportDownload {
  blob: Blob;
  filename: string;
  revision: ReportContent['revision'];
  notices: string[];
}
