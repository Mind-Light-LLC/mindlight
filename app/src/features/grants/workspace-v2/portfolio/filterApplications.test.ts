import { describe, it, expect } from 'vitest';
import {
  filterApplications,
  sortApplicationsByDeadline,
  DEFAULT_APPLICATION_FILTERS,
} from './filterApplications';
import type { ApplicationRow } from '../hooks/usePortfolioData';

const app = (overrides: Partial<ApplicationRow>): ApplicationRow =>
  ({
    id: 'a1',
    nonprofit_id: 'np1',
    status: 'in_progress',
    notes: 'Ford Foundation grant',
    assigned_to: null,
    assignee_id: null,
    ...overrides,
  }) as ApplicationRow;

describe('filterApplications', () => {
  const applications = [
    app({ id: 'a1', status: 'in_progress', notes: 'Ford Foundation' }),
    app({ id: 'a2', status: 'awarded', notes: 'MacArthur Fellowship' }),
    app({ id: 'a3', status: 'discovered', notes: 'Local arts fund', assignee_id: 'user-1' }),
  ];

  it('filters by open pipeline status', () => {
    const result = filterApplications(applications, {
      ...DEFAULT_APPLICATION_FILTERS,
      statusFilter: 'open',
    });
    expect(result.map((row) => row.id)).toEqual(['a1', 'a3']);
  });

  it('filters by search query', () => {
    const result = filterApplications(applications, {
      ...DEFAULT_APPLICATION_FILTERS,
      searchQuery: 'macarthur',
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('a2');
  });

  it('filters unassigned applications', () => {
    const result = filterApplications(applications, {
      ...DEFAULT_APPLICATION_FILTERS,
      assigneeFilter: 'unassigned',
    });
    expect(result.map((row) => row.id)).toEqual(['a1', 'a2']);
  });

  it('sorts by deadline when sortBy is deadline (folded-in Timeline behavior)', () => {
    const withDeadlines = [
      app({ id: 'far', status: 'in_progress', reminder_date: '2026-09-01' }),
      app({ id: 'none', status: 'in_progress', reminder_date: null }),
      app({ id: 'near', status: 'in_progress', reminder_date: '2026-07-01' }),
    ];
    const result = filterApplications(withDeadlines, {
      ...DEFAULT_APPLICATION_FILTERS,
      sortBy: 'deadline',
    });
    expect(result.map((row) => row.id)).toEqual(['near', 'far', 'none']);
  });
});

describe('sortApplicationsByDeadline', () => {
  it('sorts nearest deadline first and pushes no-deadline rows last', () => {
    const rows = [
      app({ id: 'none', reminder_date: null }),
      app({ id: 'later', reminder_date: '2026-12-25' }),
      app({ id: 'soonest', reminder_date: '2026-01-01' }),
    ];
    expect(sortApplicationsByDeadline(rows).map((r) => r.id)).toEqual(['soonest', 'later', 'none']);
  });

  it('is pure: does not mutate the input array', () => {
    const rows = [app({ id: 'a', reminder_date: '2026-05-01' })];
    const copy = [...rows];
    sortApplicationsByDeadline(rows);
    expect(rows).toEqual(copy);
  });
});
