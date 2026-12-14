import { describe, it, expect } from 'vitest';
import {
  toDisplayStatus,
  isOpenStatus,
  deadlineCountdown,
  answerProgress,
  formatCompactAmount,
} from './statusModel';

describe('toDisplayStatus', () => {
  it('maps the real status values onto the display labels', () => {
    expect(toDisplayStatus('discovered').label).toBe('Researching');
    expect(toDisplayStatus('saved').label).toBe('Researching');
    expect(toDisplayStatus('in_progress').label).toBe('Drafting');
    expect(toDisplayStatus('drafting').label).toBe('Drafting');
    expect(toDisplayStatus('pending').label).toBe('In review');
    expect(toDisplayStatus('submitted').label).toBe('Submitted');
    expect(toDisplayStatus('awarded').label).toBe('Awarded');
    expect(toDisplayStatus('declined').label).toBe('Declined');
  });

  it('is case and whitespace tolerant', () => {
    expect(toDisplayStatus('  Awarded ').label).toBe('Awarded');
    expect(toDisplayStatus('IN_PROGRESS').label).toBe('Drafting');
  });

  it('falls back to a neutral chip for an unknown status', () => {
    expect(toDisplayStatus('something_new').label).toBe('In progress');
    expect(toDisplayStatus('something_new').key).toBe('unknown');
  });

  it('falls back to a neutral chip for null, undefined, or empty', () => {
    expect(toDisplayStatus(null).label).toBe('In progress');
    expect(toDisplayStatus(undefined).label).toBe('In progress');
    expect(toDisplayStatus('   ').label).toBe('In progress');
  });

  it('marks won and lost states terminal, active states non-terminal', () => {
    expect(toDisplayStatus('awarded').terminal).toBe(true);
    expect(toDisplayStatus('declined').terminal).toBe(true);
    expect(toDisplayStatus('in_progress').terminal).toBe(false);
    expect(toDisplayStatus('unknown_value').terminal).toBe(false);
  });
});

describe('isOpenStatus', () => {
  it('treats terminal states as not open', () => {
    expect(isOpenStatus('awarded')).toBe(false);
    expect(isOpenStatus('declined')).toBe(false);
  });
  it('treats active and unknown states as open', () => {
    expect(isOpenStatus('in_progress')).toBe(true);
    expect(isOpenStatus(null)).toBe(true);
    expect(isOpenStatus('mystery')).toBe(true);
  });
});

describe('deadlineCountdown', () => {
  const now = new Date('2026-06-22T12:00:00Z');

  it('reports no deadline for null, empty, or malformed input', () => {
    expect(deadlineCountdown(null, now).none).toBe(true);
    expect(deadlineCountdown('', now).none).toBe(true);
    expect(deadlineCountdown('not-a-date', now).none).toBe(true);
    expect(deadlineCountdown(null, now).label).toBe('No deadline');
  });

  it('reports due today', () => {
    const r = deadlineCountdown('2026-06-22', now);
    expect(r.days).toBe(0);
    expect(r.overdue).toBe(false);
    expect(r.label).toBe('Due today');
  });

  it('reports days left in the future', () => {
    const r = deadlineCountdown('2026-06-25', now);
    expect(r.days).toBe(3);
    expect(r.label).toBe('3 days left');
  });

  it('reports overdue in the past with singular and plural', () => {
    expect(deadlineCountdown('2026-06-21', now).label).toBe('1 day overdue');
    expect(deadlineCountdown('2026-06-20', now).overdue).toBe(true);
    expect(deadlineCountdown('2026-06-20', now).label).toBe('2 days overdue');
  });
});

describe('answerProgress', () => {
  it('returns zero for null, non-object, or empty maps', () => {
    expect(answerProgress(null)).toEqual({ answered: 0, total: 0, percent: 0 });
    expect(answerProgress('nope')).toEqual({ answered: 0, total: 0, percent: 0 });
    expect(answerProgress({})).toEqual({ answered: 0, total: 0, percent: 0 });
  });

  it('counts answers with non-empty content (object form)', () => {
    const qa = {
      q1: { content: 'A real answer', word_count: 3 },
      q2: { content: '   ' },
      q3: { content: 'Another' },
    };
    expect(answerProgress(qa)).toEqual({ answered: 2, total: 3, percent: 67 });
  });

  it('counts answers in plain-string form', () => {
    expect(answerProgress({ q1: 'done', q2: '' })).toEqual({ answered: 1, total: 2, percent: 50 });
  });

  it('prefers a valid writing_progress rollup when present', () => {
    const rollup = { questions_answered: 4, total_questions: 8, percent_complete: 50 };
    expect(answerProgress({ q1: 'x' }, rollup)).toEqual({ answered: 4, total: 8, percent: 50 });
  });

  it('ignores a malformed rollup and falls back to the answer map', () => {
    const rollup = { questions_answered: 'bad', total_questions: 0 };
    expect(answerProgress({ q1: 'x' }, rollup)).toEqual({ answered: 1, total: 1, percent: 100 });
  });
});

describe('formatCompactAmount', () => {
  it('formats numbers compactly and handles missing values', () => {
    expect(formatCompactAmount(1200000)).toBe('$1.2M');
    expect(formatCompactAmount(50000)).toMatch(/^\$50(\.0)?K$/);
    expect(formatCompactAmount(0)).toMatch(/^\$0/);
    expect(formatCompactAmount(null)).toBe('-');
    expect(formatCompactAmount(undefined)).toBe('-');
    expect(formatCompactAmount(Number.NaN)).toBe('-');
  });
});
