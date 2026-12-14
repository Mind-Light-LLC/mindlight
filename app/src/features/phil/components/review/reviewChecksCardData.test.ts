import { describe, expect, it } from 'vitest';
import type { PhilV3Card } from '@/types/philV3Envelope';
import fixture from './__fixtures__/reviewChecksCard.fixture.json';
import { editedAtLabel, reviewChecksCardView } from './reviewChecksCardData';

const FIXTURE: PhilV3Card = fixture;

function card(data: unknown): PhilV3Card {
  return { id: 'c1', kind: 'review_checks', title: 'Check', data: data as Record<string, unknown> };
}

describe('reviewChecksCardView', () => {
  it('reads the shared fixture: five checks, three pass, whose work, the fix and the person item', () => {
    const view = reviewChecksCardView(FIXTURE);
    expect(view).not.toBeNull();
    expect(view?.checks.map((check) => check.status)).toEqual([
      'pass',
      'pass',
      'flag',
      'pass',
      'flag',
    ]);
    expect(view?.passCount).toBe(3);
    expect(view?.author).toEqual({ name: 'Maria Chen', editedAt: '2026-12-09T18:20:00.000Z' });
    expect(view?.subject).toBe("Maria Chen's version, against Hartwell's 2027 guidelines");
    expect(view?.fix?.title).toBe('Fix the indirect rate');
    expect(view?.needsPerson).toHaveLength(1);
  });

  it('drops malformed check rows instead of guessing', () => {
    const view = reviewChecksCardView(
      card({
        checks: [
          { label: 'Kept', status: 'pass' },
          { label: 'Bad status', status: 'maybe' },
          { status: 'flag' },
          'not a row',
          null,
          { label: '  ', status: 'flag' },
          { label: 'Unknown is honest', status: 'unknown', reason: 'No policy found on file.' },
        ],
      }),
    );
    expect(view?.checks.map((check) => check.label)).toEqual(['Kept', 'Unknown is honest']);
    expect(view?.checks[0]?.id).toBe('check-0');
    expect(view?.passCount).toBe(1);
  });

  it('returns null when there is no usable check, so the generic card renders', () => {
    expect(reviewChecksCardView(card(undefined))).toBeNull();
    expect(reviewChecksCardView(card({}))).toBeNull();
    expect(reviewChecksCardView(card({ checks: 'five' }))).toBeNull();
    expect(reviewChecksCardView(card({ checks: [{ label: 'x', status: 'nope' }] }))).toBeNull();
    expect(reviewChecksCardView(card([{ label: 'x', status: 'pass' }]))).toBeNull();
  });

  it('caps the number of checks and keeps only citations with a kind', () => {
    const checks = Array.from({ length: 30 }, (_, i) => ({
      label: `Check ${i}`,
      status: 'pass',
      citations: [{ kind: 'grant', grantId: 'g1' }, { grantId: 'no-kind' }, 'junk'],
    }));
    const view = reviewChecksCardView(card({ checks }));
    expect(view?.checks).toHaveLength(20);
    expect(view?.checks[0]?.citations).toEqual([{ kind: 'grant', grantId: 'g1' }]);
  });

  it('ignores a fix with no title and an author with no name', () => {
    const view = reviewChecksCardView(
      card({
        checks: [{ label: 'One', status: 'flag' }],
        fix: { summary: 'No title' },
        author: { editedAt: '2026-12-09T18:20:00.000Z' },
        needsPerson: [{ reason: 'no label' }, { label: 'Board approval' }],
      }),
    );
    expect(view?.fix).toBeNull();
    expect(view?.author).toBeNull();
    expect(view?.needsPerson).toEqual([{ label: 'Board approval', reason: null }]);
  });
});

describe('editedAtLabel', () => {
  it('shows only the time on the same day and the date otherwise', () => {
    const at = '2026-12-09T18:20:00.000Z';
    const sameDay = new Date(at);
    const later = new Date(sameDay.getTime() + 3 * 24 * 60 * 60 * 1000);
    expect(editedAtLabel(at, sameDay)).toMatch(/^edited \d{1,2}:\d{2}\s(AM|PM)$/);
    expect(editedAtLabel(at, later)).toMatch(
      /^edited [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2}\s(AM|PM)$/,
    );
  });

  it('returns null for a missing or invalid stamp', () => {
    expect(editedAtLabel(null)).toBeNull();
    expect(editedAtLabel('yesterday')).toBeNull();
  });
});
