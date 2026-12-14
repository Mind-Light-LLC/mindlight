import { describe, it, expect } from 'vitest';
import { resolveApplicationDeadline, NO_DEADLINE } from './deadlineModel';

const NOW = new Date('2026-07-27T12:00:00Z');

describe('resolveApplicationDeadline', () => {
  it('reports no deadline when neither date is present', () => {
    const resolved = resolveApplicationDeadline({ status: 'saved' }, NOW);
    expect(resolved).toEqual(NO_DEADLINE);
  });

  it('prefers the org own reminder date over the funder window', () => {
    const resolved = resolveApplicationDeadline(
      {
        status: 'in_progress',
        reminder_date: '2026-07-30',
        grant_opportunity: { deadline: '2026-08-30' },
      },
      NOW,
    );
    expect(resolved.source).toBe('own');
    expect(resolved.label).toBe('3 days left');
    expect(resolved.late).toBe(false);
  });

  it('falls back to the funder window when the org set no date', () => {
    const resolved = resolveApplicationDeadline(
      { status: 'in_progress', grant_opportunity: { deadline: '2026-07-30' } },
      NOW,
    );
    expect(resolved.source).toBe('opportunity');
    expect(resolved.label).toBe('3 days left');
  });

  // The All Peoples defect: three rows saved in March, never started, rendered
  // as 96 to 126 days overdue in the urgent red.
  it('calls a passed window on never-started work closed, not overdue', () => {
    const resolved = resolveApplicationDeadline(
      { status: 'saved', grant_opportunity: { deadline: '2026-03-23' } },
      NOW,
    );
    expect(resolved.windowClosed).toBe(true);
    expect(resolved.late).toBe(false);
    expect(resolved.label).toBe('Closed 126 days ago');
  });

  it('keeps the late signal for work the org actually started', () => {
    const resolved = resolveApplicationDeadline(
      { status: 'in_progress', grant_opportunity: { deadline: '2026-07-25' } },
      NOW,
    );
    expect(resolved.late).toBe(true);
    expect(resolved.windowClosed).toBe(false);
    expect(resolved.label).toBe('2 days overdue');
  });

  it('treats a drafted application as started even when the status is stale', () => {
    const resolved = resolveApplicationDeadline(
      { status: 'saved', phil_drafted_at: '2026-07-01T00:00:00Z', reminder_date: '2026-07-25' },
      NOW,
    );
    expect(resolved.late).toBe(true);
  });

  it('does not alarm on a passed deadline once the application concluded', () => {
    for (const application of [
      { status: 'submitted', reminder_date: '2026-07-20' },
      { status: 'awarded', reminder_date: '2026-07-20' },
      { status: 'declined', reminder_date: '2026-07-20' },
    ]) {
      const resolved = resolveApplicationDeadline(application, NOW);
      expect(resolved.late).toBe(false);
      expect(resolved.label).toBe('Closed 7 days ago');
    }
  });
});
