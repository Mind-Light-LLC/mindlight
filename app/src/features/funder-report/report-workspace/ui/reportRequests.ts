import { orgReportArtifactsApi } from '@api';
import {
  validateSavedReport,
  type ReportSnapshot,
  type SavedReportRevision,
} from '@features/artifacts';

export type SaveRequest = Parameters<typeof orgReportArtifactsApi.save>[0];
type ErrorCode = 'conflict' | 'forbidden' | 'unavailable' | 'invalid' | 'retry' | 'missing';
export class ReportWorkspaceError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ReportWorkspaceError';
  }
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => JSON.stringify(key) + ':' + canonical(item))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
export function makeCreateRequest(doc: ReportSnapshot, requestId: string): SaveRequest {
  return {
    nonprofitId: doc.attrs.reporting.scope.nonprofitId,
    artifactId: doc.attrs.reporting.reportId,
    expectedVersion: 0,
    requestId,
    action: 'save',
    doc: structuredClone({ ...doc }),
  };
}
export async function saveReport(request: SaveRequest): Promise<SavedReportRevision> {
  const submitted = structuredClone(request);
  const result = await orgReportArtifactsApi.save(submitted);
  if (result.error) throw new ReportWorkspaceError(result.error.code, result.error.message);
  const checked = validateSavedReport(result.data);
  const saved = checked.value;
  const comparable = saved ? structuredClone(saved.doc) : null;
  const sent = submitted.doc as unknown as ReportSnapshot;
  if (comparable) comparable.attrs.reporting.review = sent.attrs.reporting.review;
  if (
    !saved ||
    saved.nonprofitId !== submitted.nonprofitId ||
    saved.artifactId !== submitted.artifactId ||
    saved.checkpointId !== submitted.requestId ||
    saved.version !== submitted.expectedVersion + 1 ||
    canonical(comparable) !== canonical(submitted.doc) ||
    saved.doc.attrs.reporting.review.status !==
      (submitted.action === 'review' ? 'reviewed' : 'draft')
  ) {
    throw new ReportWorkspaceError(
      'retry',
      'The saved report could not be confirmed. Keep this draft open and retry the same save.',
    );
  }
  return saved;
}
export async function readReport(
  nonprofitId: string,
  artifactId: string,
  version?: number,
): Promise<SavedReportRevision> {
  const result = await orgReportArtifactsApi.get(nonprofitId, artifactId, version);
  if (result.error) throw new ReportWorkspaceError(result.error.code, result.error.message);
  const checked = validateSavedReport(result.data);
  if (
    !checked.value ||
    checked.value.nonprofitId !== nonprofitId ||
    checked.value.artifactId !== artifactId ||
    (version !== undefined && checked.value.version !== version)
  ) {
    throw new ReportWorkspaceError(
      'invalid',
      'This report could not be verified for your workspace. Reopen it from the report list.',
    );
  }
  return checked.value;
}
