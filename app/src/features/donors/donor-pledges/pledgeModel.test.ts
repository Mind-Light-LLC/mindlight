import { describe, expect, it } from 'vitest';
import {
  addMonths,
  buildPledgeSchedule,
  commitmentTotals,
  daysUntil,
  formatMoney,
  isPartlyReceived,
  isSettled,
  nextDueInstallment,
  pledgeHealth,
  pledgeHealthLabel,
  pledgeProgress,
  totalReceivedDefault,
  type InstallmentLike,
} from './pledgeModel';

const TODAY = '2026-08-05';

describe('addMonths', () => {
  it('advances whole months', () => {
    expect(addMonths('2026-08-05', 1)).toBe('2026-09-05');
    expect(addMonths('2026-08-05', 3)).toBe('2026-11-05');
  });

  it('rolls over the year boundary', () => {
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
  });

  it('clamps to the end of a shorter month instead of drifting forward', () => {
    // The bug this prevents: Jan 31 + 1 month landing in March.
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-03-31', 1)).toBe('2026-04-30');
  });

  it('returns the input unchanged when it is not a date', () => {
    expect(addMonths('', 1)).toBe('');
    expect(addMonths('not-a-date', 1)).toBe('not-a-date');
  });
});

describe('buildPledgeSchedule', () => {
  it('splits evenly and dates each installment by frequency', () => {
    const lines = buildPledgeSchedule({
      totalAmount: 1200,
      installmentCount: 4,
      frequency: 'quarterly',
      startDate: '2026-09-01',
    });
    expect(lines).toHaveLength(4);
    expect(lines.map((l) => l.dueDate)).toEqual([
      '2026-09-01',
      '2026-12-01',
      '2027-03-01',
      '2027-06-01',
    ]);
    expect(lines.map((l) => l.amount)).toEqual([300, 300, 300, 300]);
    expect(lines.map((l) => l.sequenceNumber)).toEqual([1, 2, 3, 4]);
  });

  it('adds back to the total exactly when the split does not divide', () => {
    const lines = buildPledgeSchedule({
      totalAmount: 100,
      installmentCount: 3,
      frequency: 'monthly',
      startDate: '2026-01-01',
    });
    const summed = lines.reduce((sum, l) => sum + Math.round(l.amount * 100), 0);
    expect(summed).toBe(10000);
    // The stray cents land on the earliest payments, not the last one.
    expect(lines.map((l) => l.amount)).toEqual([33.34, 33.33, 33.33]);
  });

  it('returns nothing for inputs that cannot describe a pledge', () => {
    const base = { frequency: 'monthly' as const, startDate: '2026-01-01' };
    expect(buildPledgeSchedule({ ...base, totalAmount: 0, installmentCount: 3 })).toEqual([]);
    expect(buildPledgeSchedule({ ...base, totalAmount: 100, installmentCount: 0 })).toEqual([]);
    expect(
      buildPledgeSchedule({
        totalAmount: 100,
        installmentCount: 3,
        frequency: 'monthly',
        startDate: '',
      }),
    ).toEqual([]);
  });
});

describe('installment state', () => {
  const installment = (over: Partial<InstallmentLike> = {}): InstallmentLike => ({
    amount: 100,
    received_amount: 0,
    due_date: '2026-09-01',
    status: 'scheduled',
    ...over,
  });

  it('settles on full receipt or a write-off', () => {
    expect(isSettled(installment({ received_amount: 100 }))).toBe(true);
    expect(isSettled(installment({ received_amount: 40 }))).toBe(false);
    expect(isSettled(installment({ status: 'written_off' }))).toBe(true);
  });

  it('reads a short payment as partly received rather than settled', () => {
    // pledge_installments_status_check has no 'partial' value, so this is the
    // only place partial payment can be represented.
    expect(isPartlyReceived(installment({ received_amount: 40 }))).toBe(true);
    expect(isPartlyReceived(installment({ received_amount: 0 }))).toBe(false);
    expect(isPartlyReceived(installment({ received_amount: 100 }))).toBe(false);
  });

  it('picks the earliest unsettled installment', () => {
    const next = nextDueInstallment([
      installment({ due_date: '2026-12-01' }),
      installment({ due_date: '2026-09-01', received_amount: 100 }),
      installment({ due_date: '2026-10-01' }),
    ]);
    expect(next?.due_date).toBe('2026-10-01');
  });

  it('has nothing next when every installment is settled', () => {
    expect(nextDueInstallment([installment({ received_amount: 100 })])).toBeNull();
  });
});

describe('pledgeHealth', () => {
  const schedule = (dueDate: string): InstallmentLike[] => [
    { amount: 100, received_amount: 0, due_date: dueDate, status: 'scheduled' },
  ];
  const pledge = { total_amount: 100, received_amount: 0, status: 'active' };

  it('reads overdue when the next installment is past', () => {
    expect(pledgeHealth(pledge, schedule('2026-08-04'), TODAY)).toBe('overdue');
  });

  it('reads due soon inside the two-week window, on track outside it', () => {
    expect(pledgeHealth(pledge, schedule('2026-08-15'), TODAY)).toBe('dueSoon');
    expect(pledgeHealth(pledge, schedule('2026-09-30'), TODAY)).toBe('onTrack');
  });

  it('reads complete once the money is in, whatever the schedule says', () => {
    const paid = { total_amount: 100, received_amount: 100, status: 'active' };
    expect(pledgeHealth(paid, schedule('2026-08-04'), TODAY)).toBe('complete');
    expect(pledgeHealth({ ...pledge, status: 'fulfilled' }, schedule('2026-08-04'), TODAY)).toBe(
      'complete',
    );
  });
});

describe('totals and formatting', () => {
  it('sums committed, received and outstanding across pledges', () => {
    const totals = commitmentTotals([
      { total_amount: 1000, received_amount: 250 },
      { total_amount: 500, received_amount: 500 },
    ]);
    expect(totals).toEqual({ committed: 1500, received: 750, outstanding: 750 });
  });

  it('never reports a negative outstanding balance from an overpayment', () => {
    expect(commitmentTotals([{ total_amount: 100, received_amount: 150 }]).outstanding).toBe(0);
  });

  it('reads progress as a clamped fraction and tolerates a zero total', () => {
    expect(pledgeProgress({ total_amount: 200, received_amount: 50 })).toBe(0.25);
    expect(pledgeProgress({ total_amount: 0, received_amount: 50 })).toBe(0);
    expect(pledgeProgress({ total_amount: 100, received_amount: 400 })).toBe(1);
  });

  it('counts days in both directions from today', () => {
    expect(daysUntil('2026-08-12', TODAY)).toBe(7);
    expect(daysUntil('2026-07-29', TODAY)).toBe(-7);
    expect(daysUntil(null, TODAY)).toBeNull();
  });

  it('formats money in whole dollars', () => {
    expect(formatMoney(1234.6)).toBe('$1,235');
    expect(formatMoney(null)).toBe('$0');
  });
});

describe('closed pledges', () => {
  const schedule: InstallmentLike[] = [
    { id: 'a', due_date: '2026-01-01', amount: 100, received_amount: 0 },
  ];

  it('reads as closed rather than overdue once cancelled or written off', () => {
    // The bug this prevents: a connector row with status cancelled and
    // deleted_at null is listed, and its long-past due date paints it "Overdue"
    // as though the org were still chasing the money.
    expect(pledgeHealth({ total_amount: 100, status: 'cancelled' }, schedule, TODAY)).toBe(
      'closed',
    );
    expect(pledgeHealth({ total_amount: 100, status: 'written_off' }, schedule, TODAY)).toBe(
      'closed',
    );
    expect(pledgeHealth({ total_amount: 100, status: 'active' }, schedule, TODAY)).toBe('overdue');
  });

  it('names which kind of closed it is', () => {
    expect(pledgeHealthLabel('closed', 'written_off')).toBe('Written off');
    expect(pledgeHealthLabel('closed', 'cancelled')).toBe('Cancelled');
    expect(pledgeHealthLabel('overdue', 'active')).toBe('Overdue');
  });

  it('leaves closed pledges out of committed, received and outstanding', () => {
    const totals = commitmentTotals([
      { total_amount: 1000, received_amount: 250, status: 'active' },
      { total_amount: 5000, received_amount: 0, status: 'written_off' },
      { total_amount: 400, received_amount: 0, status: 'cancelled' },
    ]);
    expect(totals).toEqual({ committed: 1000, received: 250, outstanding: 750 });
  });
});

describe('totalReceivedDefault', () => {
  it('defaults to the whole installment, never to the remaining balance', () => {
    // The bug this prevents: recordPledgePayment REPLACES received_amount, so a
    // prefilled remainder of $60 saved against a line already carrying $40
    // leaves $60 recorded instead of $100. Forty dollars vanish silently.
    expect(totalReceivedDefault({ amount: 100, received_amount: 40 })).toBe(100);
    expect(totalReceivedDefault({ amount: 100, received_amount: 0 })).toBe(100);
  });

  it('never proposes writing down an overpayment', () => {
    expect(totalReceivedDefault({ amount: 100, received_amount: 130 })).toBe(130);
  });
});
