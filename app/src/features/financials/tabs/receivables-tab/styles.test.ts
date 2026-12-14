import { describe, expect, it } from 'vitest';
import { buildDueRows, money } from './styles';

describe('receivables-tab styles and schedule helpers', () => {
  it('formats whole dollar amounts', () => {
    expect(money(60000)).toBe('$60,000');
  });

  it('builds sorted due rows and marks past_due or elapsed installments as overdue', () => {
    const rows = buildDueRows(
      [
        {
          id: 'pledge-1',
          donor_name: 'Omidyar Family Fund',
          amount: 10000,
          status: 'active',
          installments: [
            {
              id: 'inst-2',
              pledge_id: 'pledge-1',
              sequence_number: 2,
              amount: 25000,
              received_amount: 0,
              due_date: '2026-04-30',
              status: 'scheduled',
            },
            {
              id: 'inst-1',
              pledge_id: 'pledge-1',
              sequence_number: 1,
              amount: 10000,
              received_amount: 0,
              due_date: '2026-03-28',
              status: 'past_due',
            },
          ],
        },
      ],
      new Date('2026-04-09T12:00:00Z'),
    );

    expect(rows).toHaveLength(2);
    expect(rows[0].donorName).toBe('Omidyar Family Fund');
    expect(rows[0].overdue).toBe(true);
    expect(rows[0].daysOverdue).toBe(12);
    expect(rows[1].overdue).toBe(false);
  });
});
