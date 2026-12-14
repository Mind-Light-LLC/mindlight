import { describe, it, expect } from 'vitest';
import { buildFilingChecklist } from './taxFilingChecklist';
import { buildScheduleBWatchlist } from './scheduleBUtils';

describe('buildFilingChecklist', () => {
  it('marks functional expenses Review when the split is estimated', () => {
    const items = buildFilingChecklist({
      data990: {
        totalExpenses: 100000,
        functionalExpensesEstimated: true,
        functionalCoverage: 0.2,
      },
      scheduleB: buildScheduleBWatchlist([]),
      hasNarrative: false,
      hasAnalysis: false,
    });

    expect(items.find((i) => i.id === 'functional')?.status).toBe('review');
    expect(items.find((i) => i.id === 'narrative')?.status).toBe('review');
    expect(items.find((i) => i.id === 'export')?.status).toBe('ready');
  });

  it('marks functional Ready when tagged coverage replaced the estimate', () => {
    const items = buildFilingChecklist({
      data990: {
        totalExpenses: 100000,
        functionalExpensesEstimated: false,
        functionalCoverage: 0.9,
      },
      scheduleB: buildScheduleBWatchlist([]),
      hasNarrative: true,
      hasAnalysis: true,
    });

    expect(items.find((i) => i.id === 'functional')?.status).toBe('ready');
    expect(items.find((i) => i.id === 'schedule-b')?.status).toBe('ready');
    expect(items.find((i) => i.id === 'narrative')?.status).toBe('ready');
  });

  it('marks Schedule B Review when donors are near disclosure', () => {
    const scheduleB = buildScheduleBWatchlist(
      [
        {
          amount: 4200,
          status: 'completed',
          donor_name: 'Near',
          created_at: '2026-03-01T00:00:00Z',
        },
      ],
      { asOf: new Date('2026-08-06T12:00:00Z') },
    );

    const items = buildFilingChecklist({
      data990: { totalExpenses: 0, functionalExpensesEstimated: true },
      scheduleB,
      hasNarrative: false,
      hasAnalysis: false,
    });

    const scheduleItem = items.find((i) => i.id === 'schedule-b');
    expect(scheduleItem?.status).toBe('review');
    expect(scheduleItem?.detail).toMatch(/near disclosure/i);
  });
});
