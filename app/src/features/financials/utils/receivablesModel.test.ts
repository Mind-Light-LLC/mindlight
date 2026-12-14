import { describe, it, expect } from 'vitest';
import {
  buildReceivableSummary,
  isLivePledge,
  type InstallmentLike,
  type PledgeLike,
} from './receivablesModel';

const AS_OF = new Date('2026-07-28T00:00:00Z');

const pledge = (over: Partial<PledgeLike> & { id: string }): PledgeLike => ({
  donor_name: 'Donor',
  promised_at: '2024-03-01',
  total_amount: 100000,
  received_amount: 0,
  is_conditional: null,
  status: 'active',
  fund: null,
  ...over,
});

const inst = (
  pledge_id: string,
  due_date: string,
  amount: number,
  received_amount = 0,
): InstallmentLike => ({ pledge_id, due_date, amount, received_amount, status: 'scheduled' });

describe('conditionality', () => {
  it('recognises only pledges positively known to be unconditional', () => {
    const s = buildReceivableSummary(
      [
        pledge({ id: 'a', is_conditional: false, total_amount: 50000 }),
        pledge({ id: 'b', is_conditional: true, total_amount: 90000 }),
        pledge({ id: 'c', is_conditional: null, total_amount: 40000 }),
      ],
      [],
      AS_OF,
    );
    expect(s.recognised).toBe(50000);
    // 90k conditional plus 40k undetermined. Neither is a receivable.
    expect(s.withheld).toBe(130000);
    expect(s.unconditionalCount).toBe(1);
    expect(s.conditionalCount).toBe(1);
    expect(s.undeterminedCount).toBe(1);
  });

  it('never treats an unstated flag as unconditional', () => {
    // The whole point. NULL is not "probably fine": recognising it would
    // overstate both revenue and assets.
    const s = buildReceivableSummary([pledge({ id: 'a', is_conditional: null })], [], AS_OF);
    expect(s.recognised).toBe(0);
    expect(s.gaps.some((g) => g.includes('do not say whether they are conditional'))).toBe(true);
  });

  it('nets received against promised when computing what is outstanding', () => {
    const s = buildReceivableSummary(
      [pledge({ id: 'a', is_conditional: false, total_amount: 100000, received_amount: 35000 })],
      [],
      AS_OF,
    );
    expect(s.recognised).toBe(65000);
    expect(s.totalPromised).toBe(100000);
    expect(s.totalReceived).toBe(35000);
  });

  it('excludes written off and cancelled pledges entirely', () => {
    expect(isLivePledge(pledge({ id: 'x', status: 'written_off' }))).toBe(false);
    expect(isLivePledge(pledge({ id: 'x', status: 'cancelled' }))).toBe(false);
    expect(isLivePledge(pledge({ id: 'x', status: 'active' }))).toBe(true);

    const s = buildReceivableSummary(
      [
        pledge({ id: 'a', is_conditional: false, total_amount: 10000 }),
        pledge({ id: 'b', is_conditional: false, total_amount: 99999, status: 'written_off' }),
      ],
      [],
      AS_OF,
    );
    expect(s.recognised).toBe(10000);
  });
});

describe('maturity schedule', () => {
  it('buckets outstanding installments by due year and splits current from non-current', () => {
    const s = buildReceivableSummary(
      [pledge({ id: 'a', is_conditional: false, total_amount: 100000 })],
      [
        inst('a', '2026-09-01', 20000),
        inst('a', '2027-03-01', 30000),
        inst('a', '2029-03-01', 50000),
      ],
      AS_OF,
    );
    expect(s.maturity.map((m) => m.dueYear)).toEqual([2026, 2027, 2029]);
    // Within twelve months of 2026-07-28 covers 2026 and 2027.
    expect(s.currentPortion).toBe(50000);
    expect(s.nonCurrentPortion).toBe(50000);
  });

  it('schedules only recognised pledges', () => {
    // Scheduling withheld money would put it on the balance sheet by the back door.
    const s = buildReceivableSummary(
      [pledge({ id: 'unknown', is_conditional: null, total_amount: 80000 })],
      [inst('unknown', '2026-09-01', 80000)],
      AS_OF,
    );
    expect(s.maturity).toEqual([]);
    expect(s.currentPortion).toBe(0);
  });

  it('nets partial receipts and drops fully received installments', () => {
    const s = buildReceivableSummary(
      [pledge({ id: 'a', is_conditional: false, total_amount: 100000 })],
      [inst('a', '2026-09-01', 20000, 20000), inst('a', '2027-01-01', 30000, 10000)],
      AS_OF,
    );
    expect(s.maturity).toHaveLength(1);
    expect(s.maturity[0].amountOutstanding).toBe(20000);
  });

  it('flags a recognised pledge with no schedule, since it cannot be split', () => {
    const s = buildReceivableSummary([pledge({ id: 'a', is_conditional: false })], [], AS_OF);
    expect(s.gaps.some((g) => g.includes('no payment schedule'))).toBe(true);
  });

  it('ignores installments with an unusable date', () => {
    const s = buildReceivableSummary(
      [pledge({ id: 'a', is_conditional: false })],
      [{ pledge_id: 'a', due_date: null, amount: 5000, received_amount: 0, status: 'scheduled' }],
      AS_OF,
    );
    expect(s.maturity).toEqual([]);
  });
});

describe('aging and next due', () => {
  it('buckets recognised installments by days past due', () => {
    const s = buildReceivableSummary(
      [pledge({ id: 'a', is_conditional: false, total_amount: 100000, donor_name: 'Ada' })],
      [
        inst('a', '2026-08-15', 10000), // future → current
        inst('a', '2026-07-10', 15000), // 18 days past
        inst('a', '2026-06-01', 20000), // 57 days past
        inst('a', '2026-05-01', 25000), // 88 days past
        inst('a', '2026-03-01', 30000), // 149 days past
      ],
      AS_OF,
    );
    const byKey = Object.fromEntries(s.aging.map((b) => [b.key, b.amountOutstanding]));
    expect(byKey.current).toBe(10000);
    expect(byKey.d1_30).toBe(15000);
    expect(byKey.d31_60).toBe(20000);
    expect(byKey.d61_90).toBe(25000);
    expect(byKey.d90_plus).toBe(30000);
  });

  it('does not age withheld pledges', () => {
    const s = buildReceivableSummary(
      [pledge({ id: 'w', is_conditional: null, total_amount: 50000 })],
      [inst('w', '2026-03-01', 50000)],
      AS_OF,
    );
    expect(s.aging.every((b) => b.amountOutstanding === 0)).toBe(true);
    expect(s.nextDue).toBeNull();
  });

  it('picks the earliest outstanding recognised installment as next due', () => {
    const s = buildReceivableSummary(
      [pledge({ id: 'a', is_conditional: false, donor_name: 'Ada' })],
      [inst('a', '2026-09-01', 20000), inst('a', '2026-05-01', 10000)],
      AS_OF,
    );
    expect(s.nextDue?.dueDate).toBe('2026-05-01');
    expect(s.nextDue?.amountOutstanding).toBe(10000);
    expect(s.nextDue?.donorName).toBe('Ada');
    expect(s.nextDue?.daysUntilDue).toBeLessThan(0);
  });
});
