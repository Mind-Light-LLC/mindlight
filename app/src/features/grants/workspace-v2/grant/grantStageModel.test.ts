import { describe, it, expect } from 'vitest';
import { GRANT_STAGES, DEFAULT_STAGE, isGrantStage, normalizeGrantStage } from './grantStageModel';

describe('grantStageModel', () => {
  it('lists the six unified stages in the exact lifecycle order', () => {
    expect(GRANT_STAGES.map((s) => s.key)).toEqual([
      'requirements',
      'eligibility',
      'answers',
      'review',
      'export',
      'audit',
    ]);
  });

  it('uses the exact display labels', () => {
    const labels = Object.fromEntries(GRANT_STAGES.map((s) => [s.key, s.label]));
    expect(labels.requirements).toBe('Requirements');
    expect(labels.review).toBe('Review and Approval');
    expect(labels.export).toBe('Submit and Export');
    expect(labels.audit).toBe('Audit');
  });

  it('opens on Questions, so the first thing on screen is the first thing to answer', () => {
    expect(DEFAULT_STAGE).toBe('answers');
  });

  it('labels the answers stage Questions, in the funder’s own terms', () => {
    const labels = Object.fromEntries(GRANT_STAGES.map((s) => [s.key, s.label]));
    expect(labels.answers).toBe('Questions');
  });

  it('validates stage keys and normalizes legacy draft to answers', () => {
    expect(isGrantStage('eligibility')).toBe(true);
    expect(isGrantStage('answers')).toBe(true);
    expect(isGrantStage('draft')).toBe(false);
    expect(normalizeGrantStage('draft')).toBe('answers');
    expect(isGrantStage('timeline')).toBe(false);
    expect(isGrantStage(null)).toBe(false);
  });
});
