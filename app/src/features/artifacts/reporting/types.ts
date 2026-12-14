import type { DocumentTheme } from '../brand/documentTheme';
import type { FigureProvenance } from '@lib/provenance/types';

export type ReportDataState =
  'complete' | 'missing' | 'partial' | 'failed' | 'stale' | 'estimated' | 'not-applicable';
export type ReportJson =
  null | boolean | number | string | ReportJson[] | { [key: string]: ReportJson };
export interface ReportNode {
  type: string;
  text?: string;
  attrs?: { [key: string]: ReportJson };
  marks?: { type: string; attrs?: { [key: string]: ReportJson } }[];
  content?: ReportNode[];
}
export interface ReportScope {
  nonprofitId: string;
  grantId: string | null;
  programIds: string[];
  reportFamily: string;
  periodStart: string;
  periodEnd: string;
  bounds: 'inclusive';
  recipient: string;
  dueOn: string | null;
  preparer: string;
  reviewer: string;
}
export interface ReportTemplateSnapshot {
  id: string;
  version: string;
  issuer: string;
  jurisdiction: string;
  framework: string;
  effectiveDate: string;
  sourceUrl: string;
  requiredFields: string[];
  customization: string;
}
export interface ReportSourceSnapshot {
  id: string;
  nonprofitId: string;
  recordId: string;
  dateField: string;
  state: ReportDataState;
  observedAt: string;
  value: ReportJson;
  evidenceRef: string | null;
}
export interface ReportMetricSnapshot {
  id: string;
  label: string;
  nonprofitId: string;
  grantId: string | null;
  periodStart: string;
  periodEnd: string;
  value: number | null;
  state: ReportDataState;
  unit: string;
  currency: string | null;
  role: 'actual' | 'target' | 'derived';
  population: string | null;
  denominator: number | null;
  sourceIds: string[];
  provenance: FigureProvenance;
}
export interface ReportAssetSnapshot {
  state: 'captured' | 'missing' | 'unresolved';
  sourceUrl: string | null;
  sha256: string | null;
  dataUrl: string | null;
}
export interface ReportReviewState {
  status: 'draft' | 'reviewed' | 'changes-required';
  reviewerId: string | null;
  reviewedRevision: number | null;
  reviewedAt: string | null;
  reviewedArtifactId: string | null;
  reviewedCheckpointId: string | null;
}
export interface ReportMetadata {
  schemaVersion: 1;
  reportId: string;
  title: string;
  scope: ReportScope;
  template: ReportTemplateSnapshot;
  brand: {
    theme: DocumentTheme;
    logo: ReportAssetSnapshot;
    fontStatus: 'fallback' | 'unresolved';
  };
  metrics: ReportMetricSnapshot[];
  sources: ReportSourceSnapshot[];
  review: ReportReviewState;
}
export interface ReportSnapshot {
  type: 'doc';
  attrs: { reporting: ReportMetadata; [key: string]: unknown };
  content: ReportNode[];
}
export interface SavedReportRevision {
  artifactId: string;
  nonprofitId: string;
  checkpointId: string;
  version: number;
  savedAt: string;
  actorId: string;
  doc: ReportSnapshot;
}
export interface ReportValidationResult {
  value: SavedReportRevision | null;
  issues: string[];
}
export interface ReportProjection {
  format: 'pdf' | 'docx';
  revision: Omit<SavedReportRevision, 'doc'>;
  snapshot: ReportSnapshot;
  notice: string;
  issues: string[];
}
