import { describe, expect, it } from 'vitest';
import { projectSavedReport } from './projectReport';
import { reportFixture } from './reportFixture.testData';

describe('saved report export projections', () => {
  it('gives PDF and Word the same revision, prose, evidence, metrics and brand', () => {
    const report = reportFixture();
    report.doc.attrs.reporting.metrics[0].value = -125.36;
    const pdf = projectSavedReport(report, 'pdf').value;
    const word = projectSavedReport(report, 'docx').value;
    expect(pdf?.snapshot).toEqual(word?.snapshot);
    expect(pdf?.revision).toEqual(word?.revision);
    expect(pdf?.snapshot.content[0].content?.[0].text).toBe('Año de acción');
    expect(pdf?.snapshot.attrs.reporting.metrics[0].value).toBe(-125.36);
  });
  it('is stable and does not mutate the saved document or another projection', () => {
    const report = reportFixture();
    const before = structuredClone(report);
    const one = projectSavedReport(report, 'pdf').value;
    const two = projectSavedReport(report, 'pdf').value;
    expect(one).toEqual(two);
    one.snapshot.attrs.reporting.title = 'Changed export';
    expect(report).toEqual(before);
    expect(two.snapshot.attrs.reporting.title).toBe('Grant report');
  });
  it('keeps draft, missing sources and unresolved brand assets explicit', () => {
    const report = reportFixture();
    const meta = report.doc.attrs.reporting;
    meta.metrics[0].state = 'missing';
    meta.metrics[0].value = null;
    meta.brand.logo.state = 'unresolved';
    meta.scope.recipient = '';
    const projection = projectSavedReport(report, 'docx').value;
    expect(projection?.notice).toContain('Draft report');
    expect(projection?.issues).toContain('Spending in period: missing.');
    expect(projection?.issues).toContain('The organization logo was not captured.');
    expect(projection?.issues).toContain('Required report field is missing: recipient.');
  });
  it('cannot project a mismatched saved revision', () => {
    const result = projectSavedReport({ ...reportFixture(), nonprofitId: 'other' }, 'pdf');
    expect(result.value).toBeNull();
    expect(result.issues.length).toBeGreaterThan(0);
  });
});
