import { describe, it, expect } from 'vitest';
import { deriveStageProgress } from './grantStageProgress';
import { GRANT_STAGES } from './grantStageModel';

/** State of one stage by key, for readable assertions. */
function stateOf(input: Parameters<typeof deriveStageProgress>[0], key: string) {
  return deriveStageProgress(input).states.find((entry) => entry.key === key)?.state;
}

describe('deriveStageProgress', () => {
  it('reports nothing reached for an application with no rows', () => {
    const result = deriveStageProgress({});
    expect(result.position).toBe(0);
    expect(result.percent).toBe(0);
    expect(result.states[0].state).toBe('active');
    expect(result.states.slice(1).every((entry) => entry.state === 'upcoming')).toBe(true);
    expect(result.summary).toMatch(/not started/i);
  });

  it('never invents progress from a status alone when no rows exist', () => {
    // 'saved' is a real status, but nothing has been parsed, drafted or approved.
    const result = deriveStageProgress({ status: 'saved' });
    expect(result.percent).toBe(0);
    expect(stateOf({ status: 'saved' }, 'requirements')).toBe('active');
  });

  it('counts a stage complete only when a row proves it', () => {
    expect(stateOf({ requirementCount: 4 }, 'requirements')).toBe('complete');
    expect(stateOf({ hasEligibilityTrail: true }, 'eligibility')).toBe('complete');
    expect(stateOf({ decisionCount: 2 }, 'eligibility')).toBe('complete');
    // Zero rows leaves the stage unproven. It reads as the active gap when it is
    // the first one, and as upcoming behind an earlier gap.
    expect(stateOf({ requirementCount: 0 }, 'requirements')).toBe('active');
    expect(stateOf({ requirementCount: 0 }, 'eligibility')).toBe('upcoming');
    expect(stateOf({ requirementCount: 4 }, 'eligibility')).toBe('active');
  });

  it('advances the glow part-way through Questions by the real section ratio when no parsed questions exist', () => {
    const result = deriveStageProgress({
      requirementCount: 3,
      hasEligibilityTrail: true,
      sectionsTotal: 4,
      sectionsDone: 2,
    });
    // Two stages complete, then half of the third.
    expect(result.position).toBeCloseTo(2.5, 5);
    expect(result.states[2].state).toBe('active');
    expect(result.summary).toBe('Drafting: 2 of 4 deliverables done.');
  });

  it('advances the glow part-way through Questions by the real answered ratio', () => {
    const result = deriveStageProgress({
      requirementCount: 3,
      hasEligibilityTrail: true,
      questionsTotal: 6,
      questionsAnswered: 3,
    });
    // Two stages complete, then half of the third.
    expect(result.position).toBeCloseTo(2.5, 5);
    expect(result.states[2].state).toBe('active');
    expect(result.summary).toBe('Answering: 3 of 6 funder questions done.');
  });

  it('does not strand the rail on Questions for a submitted row that never parsed any', () => {
    const result = deriveStageProgress({
      status: 'submitted',
      requirementCount: 3,
      hasEligibilityTrail: true,
      questionsTotal: 0,
      questionsAnswered: 0,
    });
    expect(result.states[2].state).toBe('complete');
  });

  it('treats Questions as complete only when every deliverable is done', () => {
    expect(stateOf({ sectionsTotal: 3, sectionsDone: 2 }, 'answers')).toBe('upcoming');
    expect(stateOf({ sectionsTotal: 3, sectionsDone: 3 }, 'answers')).toBe('complete');
  });

  it('marks review and export complete once the application is submitted', () => {
    const submitted = { status: 'submitted' };
    expect(stateOf(submitted, 'review')).toBe('complete');
    expect(stateOf(submitted, 'export')).toBe('complete');
    // Not terminal: the funder has not answered, so Audit stays open.
    expect(stateOf(submitted, 'audit')).toBe('upcoming');
  });

  it('completes every stage on a terminal status with the work recorded', () => {
    const result = deriveStageProgress({
      status: 'awarded',
      requirementCount: 2,
      hasEligibilityTrail: true,
      sectionsTotal: 2,
      sectionsDone: 2,
    });
    expect(result.states.every((entry) => entry.state === 'complete')).toBe(true);
    expect(result.position).toBe(GRANT_STAGES.length - 1);
    expect(result.percent).toBe(100);
    expect(result.summary).toBe('Every stage is complete.');
  });

  it('keeps the glow at the first gap when a later stage is done out of order', () => {
    // Submitted, but the NOFO was never parsed into requirements. The rail must
    // point at the real gap rather than skipping ahead.
    const result = deriveStageProgress({ status: 'submitted' });
    expect(result.states[0].state).toBe('active');
    expect(result.position).toBe(0);
  });

  it('clamps hostile counts instead of overrunning the rail', () => {
    const result = deriveStageProgress({
      requirementCount: -5,
      sectionsTotal: 2,
      sectionsDone: 99,
      decisionCount: Number.NaN,
    });
    expect(result.position).toBeGreaterThanOrEqual(0);
    expect(result.percent).toBeGreaterThanOrEqual(0);
    expect(result.percent).toBeLessThanOrEqual(100);
  });

  it('returns one state per declared stage, in declaration order', () => {
    const result = deriveStageProgress({});
    expect(result.states.map((entry) => entry.key)).toEqual(GRANT_STAGES.map((s) => s.key));
  });
});
