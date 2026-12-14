import { validateSavedReport } from './validateReport';
import type { ReportProjection, SavedReportRevision } from './types';

export function projectSavedReport(
  revision: SavedReportRevision,
  format: 'pdf' | 'docx',
): {
  value: ReportProjection | null;
  issues: string[];
} {
  const checked = validateSavedReport(revision);
  if (!checked.value) return { value: null, issues: checked.issues };
  const { doc, ...identity } = structuredClone(checked.value);
  const meta = doc.attrs.reporting;
  const issues = meta.metrics
    .filter((m) => m.state !== 'complete')
    .map((m) => `${m.label}: ${m.state}.`);
  if (meta.brand.logo.state === 'unresolved')
    issues.push('The organization logo was not captured.');
  issues.push(`Report fonts: ${meta.brand.fontStatus}.`);
  for (const key of meta.template.requiredFields) {
    if (
      !Object.prototype.hasOwnProperty.call(meta.scope, key) ||
      !(meta.scope as unknown as Record<string, unknown>)[key]
    )
      issues.push(`Required report field is missing: ${key}.`);
  }
  return {
    value: {
      format,
      revision: identity,
      snapshot: doc,
      issues,
      notice:
        meta.review.status === 'reviewed'
          ? 'Reviewed saved revision. External edits are not covered by this review.'
          : 'Draft report. Review required before sending.',
    },
    issues: [],
  };
}
