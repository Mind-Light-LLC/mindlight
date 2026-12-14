import { describe, expect, it } from 'vitest';
import { reportFixture } from './reportFixture.testData';
import { reviewAfterReportEdit, validateSavedReport } from './validateReport';
import type { ReportMetadata } from './types';

describe('saved report contract', () => {
  it('preserves opaque document attributes and rejects unsupported structural keys', () => {
    const report = reportFixture();
    report.doc.attrs.language = 'es';
    expect(validateSavedReport(report).value?.doc).toEqual(report.doc);
    expect(validateSavedReport({ ...report, unknownRevisionField: true }).value).toBeNull();
  });
  it('rejects unsupported asset claims, empty logos and malformed image bytes', () => {
    const report = reportFixture();
    const brand = report.doc.attrs.reporting.brand;
    expect(
      validateSavedReport({
        ...report,
        doc: {
          ...report.doc,
          attrs: {
            reporting: {
              ...report.doc.attrs.reporting,
              brand: { ...brand, fontStatus: 'captured' },
            },
          },
        },
      }).value,
    ).toBeNull();
    brand.logo.state = 'captured';
    brand.logo.sha256 = 'a'.repeat(64);
    for (const dataUrl of ['data:image/png;base64,', 'data:image/png;base64,bm90YW5pbWFnZQ==']) {
      brand.logo.dataUrl = dataUrl;
      expect(validateSavedReport(report).value).toBeNull();
    }
  });
  it('rejects dangling narrative citations and editable bound-metric values', () => {
    const report = reportFixture();
    report.doc.content[0].content[0].marks[0].attrs.ref = 'uncaptured-source';
    expect(validateSavedReport(report).value).toBeNull();
    report.doc.content[0].content[0].marks[0].attrs.ref = 'source-1';
    report.doc.content[1].content = [{ type: 'text', text: '17000' }];
    expect(validateSavedReport(report).value).toBeNull();
  });
  it('rejects a review copied to another artifact or checkpoint and blank actors', () => {
    const report = reportFixture();
    Object.assign(report.doc.attrs.reporting.review, {
      status: 'reviewed',
      reviewerId: 'reviewer-1',
      reviewedArtifactId: report.artifactId,
      reviewedCheckpointId: report.checkpointId,
      reviewedRevision: 1,
      reviewedAt: report.savedAt,
    });
    expect(validateSavedReport(report).issues).toEqual([]);
    expect(validateSavedReport({ ...report, checkpointId: 'other' }).value).toBeNull();
    report.artifactId = report.doc.attrs.reporting.reportId = 'other';
    expect(validateSavedReport(report).value).toBeNull();
    expect(validateSavedReport({ ...reportFixture(), actorId: '   ' }).value).toBeNull();
  });
  it('accepts a JSON round trip and preserves measured zero and citations', () => {
    const checked = validateSavedReport(JSON.parse(JSON.stringify(reportFixture())));
    expect(checked.issues).toEqual([]);
    expect(checked.value?.doc.attrs.reporting.metrics[0].value).toBe(0);
    expect(checked.value?.doc.content[0].content?.[0].marks?.[0].type).toBe('citation');
  });
  it.each(['actorId', 'checkpointId', 'savedAt'])('requires saved revision identity %s', (key) => {
    const report = { ...reportFixture(), [key]: '' };
    expect(validateSavedReport(report).value).toBeNull();
  });
  it('rejects unknown versions and mismatched organizations', () => {
    const report = reportFixture();
    expect(validateSavedReport({ ...report, nonprofitId: 'other' }).value).toBeNull();
    const unknown = { ...report.doc.attrs.reporting, schemaVersion: 2 };
    expect(
      validateSavedReport({ ...report, doc: { ...report.doc, attrs: { reporting: unknown } } })
        .value,
    ).toBeNull();
  });
  it('rejects foreign, dangling and duplicate source identities', () => {
    const report = reportFixture();
    report.doc.attrs.reporting.sources[0].nonprofitId = 'other';
    expect(validateSavedReport(report).value).toBeNull();
    report.doc.attrs.reporting.sources = [];
    expect(validateSavedReport(report).value).toBeNull();
    report.doc.attrs.reporting.sources = [
      reportFixture().doc.attrs.reporting.sources[0],
      reportFixture().doc.attrs.reporting.sources[0],
    ];
    expect(validateSavedReport(report).value).toBeNull();
  });
  it('distinguishes unavailable values from zero and partial sources from complete ones', () => {
    const report = reportFixture();
    const metric = report.doc.attrs.reporting.metrics[0];
    metric.state = 'missing';
    expect(validateSavedReport(report).value).toBeNull();
    metric.value = null;
    expect(validateSavedReport(report).issues).toEqual([]);
    metric.state = 'complete';
    metric.value = 0;
    report.doc.attrs.reporting.sources[0].state = 'partial';
    expect(validateSavedReport(report).value).toBeNull();
  });
  it('rejects invalid periods, nonfinite values, cycles and missing logo bytes', () => {
    const report = reportFixture();
    report.doc.attrs.reporting.scope.periodEnd = '2026-02-30';
    expect(validateSavedReport(report).value).toBeNull();
    expect(validateSavedReport({ ...reportFixture(), version: Number.NaN }).value).toBeNull();
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(validateSavedReport(cycle).value).toBeNull();
    const logo = reportFixture();
    logo.doc.attrs.reporting.brand.logo.state = 'captured';
    expect(validateSavedReport(logo).value).toBeNull();
  });
  it('requires the named reviewer and the exact reviewed revision', () => {
    const report = reportFixture();
    const review = report.doc.attrs.reporting.review;
    review.status = 'reviewed';
    expect(validateSavedReport(report).value).toBeNull();
    Object.assign(review, {
      reviewerId: 'reviewer-1',
      reviewedArtifactId: 'report-1',
      reviewedCheckpointId: 'checkpoint-1',
      reviewedRevision: 1,
      reviewedAt: '2026-09-09T12:00:00Z',
    });
    expect(validateSavedReport(report).issues).toEqual([]);
    report.version = 2;
    expect(validateSavedReport(report).value).toBeNull();
  });
});

describe('review invalidation', () => {
  it.each(['scope', 'template', 'brand', 'metrics', 'sources'] as const)(
    'invalidates after %s changes',
    (key) => {
      const previous = reportFixture().doc;
      previous.attrs.reporting.review = {
        status: 'reviewed',
        reviewerId: 'reviewer-1',
        reviewedArtifactId: 'report-1',
        reviewedCheckpointId: 'checkpoint-1',
        reviewedRevision: 1,
        reviewedAt: '2026-09-09T12:00:00Z',
      };
      const next = structuredClone(previous);
      const edits: { [K in typeof key]: (meta: ReportMetadata) => void } = {
        scope: (m) => {
          m.scope.recipient = 'Changed';
        },
        template: (m) => {
          m.template.version = '2';
        },
        brand: (m) => {
          m.brand.theme.accent = '#123456';
        },
        metrics: (m) => {
          m.metrics[0].value = 25;
        },
        sources: (m) => {
          m.sources[0].value = 25;
        },
      };
      edits[key](next.attrs.reporting);
      expect(reviewAfterReportEdit(previous, next).status).toBe('draft');
    },
  );
  it('invalidates prose edits and cannot approve by copying a new review field', () => {
    const previous = reportFixture().doc;
    const next = structuredClone(previous);
    next.attrs.reporting.review.status = 'reviewed';
    expect(reviewAfterReportEdit(previous, next).status).toBe('draft');
    next.content[0].content[0].text = 'Changed narrative';
    expect(reviewAfterReportEdit(previous, next).reviewerId).toBeNull();
  });
});

it('rejects dangling document metric bindings and unsafe template links', () => {
  const report = reportFixture();
  report.doc.content[1].attrs.metricId = 'missing';
  expect(validateSavedReport(report).value).toBeNull();
  report.doc.content[1].attrs.metricId = 'spent';
  report.doc.attrs.reporting.template.sourceUrl = 'javascript:alert(1)';
  expect(validateSavedReport(report).value).toBeNull();
});
