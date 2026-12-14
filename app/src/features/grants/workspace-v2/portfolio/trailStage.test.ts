import { describe, it, expect } from 'vitest';
import { trailStageIndex, nextMoveForApplication, TRAIL_STAGE_LABELS } from './trailStage';

describe('TRAIL_STAGE_LABELS', () => {
  it('is the five familiar stages, in order', () => {
    expect(TRAIL_STAGE_LABELS).toEqual([
      'Requirements',
      'Write',
      'Green light',
      'Submit & Export',
      'Hear back',
    ]);
  });
});

describe('trailStageIndex', () => {
  it('is Requirements (0) for a researching application', () => {
    expect(trailStageIndex({ status: 'discovered' })).toBe(0);
    expect(trailStageIndex({ status: null })).toBe(0);
  });

  it('is Write (1) while drafting', () => {
    expect(trailStageIndex({ status: 'in_progress' })).toBe(1);
    expect(trailStageIndex({ status: 'draft' })).toBe(1);
  });

  it('is Green light (2) once Phil has drafted, even if status lags behind', () => {
    expect(trailStageIndex({ status: 'in_progress', phil_drafted_at: '2026-07-01' })).toBe(2);
    expect(trailStageIndex({ status: 'pending' })).toBe(2);
  });

  it('is Submit & Export (3) once approved but not yet submitted', () => {
    expect(
      trailStageIndex({
        status: 'in_progress',
        phil_drafted_at: '2026-07-01',
        approved_at: '2026-07-02',
      }),
    ).toBe(3);
  });

  it('is Hear back (4) once submitted', () => {
    expect(trailStageIndex({ status: 'submitted' })).toBe(4);
    expect(trailStageIndex({ status: 'in_progress', submitted_date: '2026-07-05' })).toBe(4);
  });

  it('is Hear back (4) for a terminal awarded or declined result', () => {
    expect(trailStageIndex({ status: 'awarded' })).toBe(4);
    expect(trailStageIndex({ status: 'declined' })).toBe(4);
  });
});

describe('nextMoveForApplication', () => {
  it('asks to check requirements at stage 0', () => {
    expect(nextMoveForApplication({ status: 'discovered' })).toBe('Check requirements');
  });

  it('asks to start writing when there are no questions yet', () => {
    expect(nextMoveForApplication({ status: 'in_progress' })).toBe('Start writing');
  });

  it('asks to answer the remaining questions while writing', () => {
    const app = {
      status: 'in_progress',
      question_answers: { q1: { content: 'done' }, q2: { content: '' }, q3: { content: '' } },
    };
    expect(nextMoveForApplication(app)).toBe('Answer 2 questions');
  });

  it('asks to send for a green light once every question is answered', () => {
    const app = {
      status: 'in_progress',
      question_answers: { q1: { content: 'done' }, q2: { content: 'done' } },
    };
    expect(nextMoveForApplication(app)).toBe('Send for a green light');
  });

  it('nudges the assignee by name at the Green light stage', () => {
    expect(nextMoveForApplication({ status: 'pending' }, 'Ada Lovelace')).toBe(
      'Nudge Ada Lovelace',
    );
  });

  it('falls back to a generic ask when nobody is assigned at Green light', () => {
    expect(nextMoveForApplication({ status: 'pending' }, null)).toBe('Ask for a green light');
  });

  it('asks to submit it once approved', () => {
    expect(
      nextMoveForApplication({
        status: 'in_progress',
        phil_drafted_at: '2026-07-01',
        approved_at: '2026-07-02',
      }),
    ).toBe('Submit it');
  });

  it('shows an honest, stage-specific Hear back message', () => {
    expect(nextMoveForApplication({ status: 'submitted' })).toBe('Wait to hear back');
    expect(nextMoveForApplication({ status: 'awarded' })).toBe('See what you won');
    expect(nextMoveForApplication({ status: 'declined' })).toBe('See what happened');
  });
});
