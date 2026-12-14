import { savedReportSchema } from './reportSchema';
import type {
  ReportReviewState,
  ReportSnapshot,
  ReportValidationResult,
  SavedReportRevision,
} from './types';

function validLogo(dataUrl: string | null): boolean {
  const match = dataUrl?.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || match[2].length % 4 !== 0) return false;
  try {
    const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
    return match[1] === 'png'
      ? bytes.length >= 24 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)
      : bytes.length > 4 &&
          bytes[0] === 255 &&
          bytes[1] === 216 &&
          bytes[bytes.length - 2] === 255 &&
          bytes[bytes.length - 1] === 217;
  } catch {
    return false;
  }
}
function boundedJson(value: unknown, depth = 0, seen = new Set<object>()): boolean {
  if (depth > 30) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return false;
  seen.add(value);
  const valid = Object.values(value).every((v) => boundedJson(v, depth + 1, seen));
  seen.delete(value);
  return valid;
}
export function validateSavedReport(value: unknown): ReportValidationResult {
  if (!boundedJson(value))
    return {
      value: null,
      issues: ['Report must contain finite JSON values without cycles or excessive nesting.'],
    };
  const parsed = savedReportSchema.safeParse(value);
  if (!parsed.success)
    return {
      value: null,
      issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  const revision = parsed.data as SavedReportRevision;
  const meta = revision.doc.attrs.reporting;
  const issues: string[] = [];
  if (meta.reportId !== revision.artifactId || meta.scope.nonprofitId !== revision.nonprofitId)
    issues.push('Report identity or organization does not match its saved revision.');
  if (meta.scope.periodStart > meta.scope.periodEnd)
    issues.push('Reporting period ends before it starts.');
  const sourceIds = new Set(meta.sources.map((s) => s.id));
  if (sourceIds.size !== meta.sources.length) issues.push('Source IDs must be unique.');
  if (new Set(meta.metrics.map((m) => m.id)).size !== meta.metrics.length)
    issues.push('Metric IDs must be unique.');
  for (const source of meta.sources) {
    if (source.nonprofitId !== revision.nonprofitId)
      issues.push(`Source ${source.id} belongs to another organization.`);
  }
  for (const metric of meta.metrics) {
    if (
      metric.nonprofitId !== revision.nonprofitId ||
      metric.grantId !== meta.scope.grantId ||
      metric.periodStart < meta.scope.periodStart ||
      metric.periodEnd > meta.scope.periodEnd ||
      metric.periodStart > metric.periodEnd
    )
      issues.push(`Metric ${metric.id} has inconsistent scope.`);
    if (metric.sourceIds.some((id) => !sourceIds.has(id)))
      issues.push(`Metric ${metric.id} references a missing source.`);
    if (
      metric.state === 'complete' &&
      (metric.value === null ||
        !metric.sourceIds.length ||
        metric.sourceIds.some(
          (id) => meta.sources.find((s) => s.id === id)?.state !== 'complete',
        ) ||
        metric.provenance.gaps.some((g) => g.severity === 'blocking'))
    )
      issues.push(`Metric ${metric.id} cannot claim complete evidence.`);
    if (['missing', 'failed', 'not-applicable'].includes(metric.state) && metric.value !== null)
      issues.push(`Metric ${metric.id} cannot present an unavailable value.`);
  }
  const metricIds = new Set(meta.metrics.map((m) => m.id));
  const citationIds = new Set(meta.sources.flatMap((s) => [s.id, s.evidenceRef]).filter(Boolean));
  const checkNodes = (nodes: typeof revision.doc.content) => {
    for (const node of nodes) {
      if (
        node.type === 'reportMetric' &&
        (typeof node.attrs?.metricId !== 'string' || !metricIds.has(node.attrs.metricId))
      )
        issues.push('The document references a missing bound metric.');
      if (
        node.type === 'reportMetric' &&
        (node.text !== undefined ||
          node.content !== undefined ||
          Object.keys(node.attrs ?? {}).some((key) => key !== 'metricId'))
      )
        issues.push('Bound metrics must be reference-only leaves without editable values.');
      for (const mark of node.marks ?? []) {
        if (
          mark.type === 'citation' &&
          (typeof mark.attrs?.ref !== 'string' || !citationIds.has(mark.attrs.ref))
        )
          issues.push('A narrative citation has no captured source.');
      }
      if (node.content) checkNodes(node.content);
    }
  };
  checkNodes(revision.doc.content);
  const logo = meta.brand.logo;
  if (logo.state === 'captured' && (!validLogo(logo.dataUrl) || !logo.sha256))
    issues.push('Captured logo requires embedded PNG/JPEG data and a digest.');
  if (logo.state !== 'captured' && (logo.dataUrl || logo.sha256))
    issues.push('Unresolved logo cannot claim captured bytes.');
  if (
    meta.review.status === 'reviewed' &&
    (!meta.review.reviewerId ||
      !meta.review.reviewedAt ||
      meta.review.reviewedRevision !== revision.version ||
      meta.review.reviewedArtifactId !== revision.artifactId ||
      meta.review.reviewedCheckpointId !== revision.checkpointId)
  )
    issues.push('Review does not identify this saved revision and reviewer.');
  return { value: issues.length ? null : revision, issues };
}
function canonical(value: unknown): string {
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
export function reviewAfterReportEdit(
  previous: ReportSnapshot,
  next: ReportSnapshot,
): ReportReviewState {
  const content = (doc: ReportSnapshot) => ({
    ...doc,
    attrs: { ...doc.attrs, reporting: { ...doc.attrs.reporting, review: null } },
  });
  if (
    canonical(content(previous)) === canonical(content(next)) &&
    canonical(previous.attrs.reporting.review) === canonical(next.attrs.reporting.review)
  )
    return { ...previous.attrs.reporting.review };
  return {
    status: 'draft',
    reviewerId: null,
    reviewedRevision: null,
    reviewedAt: null,
    reviewedArtifactId: null,
    reviewedCheckpointId: null,
  };
}
