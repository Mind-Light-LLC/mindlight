import { describe, it, expect } from 'vitest';
import type { DonorTaskRow } from '@api';
import { buildDueFollowUps, donorFollowUps, isOpenFollowUp } from './followUpModel';

const NOW = new Date('2026-08-05T12:00:00.000Z').getTime();
const daysAgo = (n: number): string => new Date(NOW - n * 86_400_000).toISOString();
const inDays = (n: number): string => new Date(NOW + n * 86_400_000).toISOString();

const task = (over: Partial<DonorTaskRow>): DonorTaskRow => ({
  id: 't',
  nonprofit_id: 'np',
  assigner_profile_id: 'u1',
  assignee_profile_id: 'u1',
  title: 'Follow up',
  body: null,
  status: 'open',
  source: 'donor_followup',
  due_date: inDays(1),
  priority: 'medium',
  completed_at: null,
  created_at: daysAgo(3),
  updated_at: daysAgo(3),
  donor_key: 'maria@x.org',
  donor_label: 'Maria Reyes',
  ...over,
});

describe('isOpenFollowUp', () => {
  it('treats a completed_at stamp as closed even when the status still says open', () => {
    expect(isOpenFollowUp(task({}))).toBe(true);
    expect(isOpenFollowUp(task({ status: 'done' }))).toBe(false);
    expect(isOpenFollowUp(task({ completed_at: daysAgo(1) }))).toBe(false);
  });
});

describe('donorFollowUps', () => {
  const tasks = [
    task({ id: 'soon', due_date: inDays(1) }),
    task({ id: 'late', due_date: daysAgo(4) }),
    task({ id: 'undated', due_date: null }),
    task({ id: 'other', donor_key: 'someone@x.org' }),
    task({ id: 'done', completed_at: daysAgo(1) }),
  ];

  it('keeps only this donor, only open, most overdue first, undated last', () => {
    expect(donorFollowUps(tasks, 'maria@x.org', NOW).map((t) => t.id)).toEqual([
      'late',
      'soon',
      'undated',
    ]);
  });

  it('returns nothing for an unidentifiable donor', () => {
    expect(donorFollowUps(tasks, '', NOW)).toEqual([]);
  });
});

describe('buildDueFollowUps', () => {
  it('returns nothing at all when nothing is due, so the strip can render nothing', () => {
    const result = buildDueFollowUps(
      [task({ due_date: null }), task({ due_date: inDays(30) })],
      NOW,
    );
    expect(result).toEqual({ rows: [], moreCount: 0, total: 0 });
  });

  it('includes overdue and the next week, and excludes further-out deadlines', () => {
    const result = buildDueFollowUps(
      [
        task({ id: 'late', due_date: daysAgo(9) }),
        task({ id: 'today', due_date: inDays(0) }),
        task({ id: 'week', due_date: inDays(7) }),
        task({ id: 'far', due_date: inDays(8) }),
      ],
      NOW,
    );
    expect(result.rows.map((r) => r.id)).toEqual(['late', 'today', 'week']);
    expect(result.rows[0].due).toBe('Overdue by 9 days');
    expect(result.rows[0].overdue).toBe(true);
    expect(result.rows[1].due).toBe('Due today');
    expect(result.rows[1].overdue).toBe(false);
  });

  it('skips tasks with no donor linkage', () => {
    const result = buildDueFollowUps([task({ id: 'plain', donor_key: null })], NOW);
    expect(result.total).toBe(0);
  });

  it('caps at the row limit and reports the remainder', () => {
    const many = Array.from({ length: 8 }, (_, i) => task({ id: `t${i}`, due_date: daysAgo(i) }));
    const result = buildDueFollowUps(many, NOW);
    expect(result.rows).toHaveLength(5);
    expect(result.moreCount).toBe(3);
    expect(result.total).toBe(8);
  });

  it('names an unlabeled donor Anonymous rather than rendering blank', () => {
    const result = buildDueFollowUps([task({ donor_label: '  ' })], NOW);
    expect(result.rows[0].donorLabel).toBe('Anonymous');
  });
});
