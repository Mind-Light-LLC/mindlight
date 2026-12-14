import { describe, expect, it } from 'vitest';

import type { InvoiceRecord } from '../../../tabs/spending/VendorsInvoicesSection/types';
import {
  buildBillsFace,
  dueLabel,
  type BillsFaceInput,
  type RecurringBillScheduleLike,
} from './billsFace';

/** Tuesday, November 10, 2026, mid-morning on the reader's calendar. */
const TUESDAY = new Date(2026, 10, 10, 9, 30);

const bill = (id: string, status: string, due: string | null, amount: number | null) =>
  ({ id, status, due_date: due, amount, currency: 'USD' }) as InvoiceRecord;

const RENT = bill('b1', 'pending', '2026-11-12', 420000);
const FOOD = bill('b2', 'approved', '2026-11-13', 215000);
const DESIGN = bill('b3', 'draft', '2026-11-20', 80000);
const UNDATED = bill('b4', 'pending', null, 50000);
const PAID = bill('b5', 'paid', '2026-11-11', 99900);
const REJECTED = bill('b6', 'rejected', '2026-11-12', 10000);
const LATE = bill('b7', 'scheduled', '2026-11-08', 130000);

function input(
  rows: InvoiceRecord[],
  status: BillsFaceInput['invoices']['status'] = 'ready',
  recurringExpenses?: readonly RecurringBillScheduleLike[],
) {
  return { invoices: { status, rows, retry: () => undefined }, recurringExpenses };
}

describe('buildBillsFace', () => {
  it('adds up what is due this week, by recorded due date, and flags what is past due', () => {
    const every = [RENT, FOOD, DESIGN, UNDATED, PAID, REJECTED, LATE];
    const face = buildBillsFace(input(every), TUESDAY);
    expect(face).toMatchObject({
      state: 'ready',
      count: 5,
      figure: { value: 6350, currency: 'USD', unit: '' },
      line: 'due this week across 2 bills',
      nextDue: '2026-11-08',
      note: '1 bill has no due date recorded.',
      flag: '1 past due',
    });
    const week = face.days.map((day) => `${day.initial}${day.count}`).join(' ');
    expect(week).toBe('T0 W0 T1 F1 S0 S0 M0');
    expect(face.days[0]).toMatchObject({ date: '2026-11-10', today: true });
    expect(face.days[6]).toMatchObject({ date: '2026-11-16', today: false });
    expect(face.days[2].share).toBe(1);
    expect(face.days[3].share).toBeCloseTo(215000 / 420000);
  });

  it('flags bills waiting for an approval when nothing is past due', () => {
    expect(buildBillsFace(input([RENT, FOOD, UNDATED]), TUESDAY).flag).toBe(
      '2 waiting for approval',
    );
    expect(buildBillsFace(input([FOOD]), TUESDAY).flag).toBeNull();
  });

  it('names the next recorded due date when nothing falls in the week', () => {
    const face = buildBillsFace(input([DESIGN, UNDATED]), TUESDAY);
    expect(face).toMatchObject({
      figure: null,
      line: 'Nothing is due this week. The next bill is due November 20.',
      note: '1 bill has no due date recorded.',
      nextDue: '2026-11-20',
    });
    expect(face.days.every((day) => day.share === 0)).toBe(true);
    expect(buildBillsFace(input([LATE]), TUESDAY)).toMatchObject({
      line: 'Nothing is due this week.',
      flag: '1 past due',
    });
  });

  it('never works out a due date the bill does not record', () => {
    const second = { ...UNDATED, id: 'b8', due_date: 'net 30' };
    expect(buildBillsFace(input([UNDATED, second]), TUESDAY)).toMatchObject({
      figure: null,
      nextDue: null,
      note: null,
      line: 'None of the 2 bills to pay has a due date recorded.',
    });
    expect(buildBillsFace(input([UNDATED]), TUESDAY).line).toBe(
      'The one bill to pay has no due date recorded.',
    );
  });

  it('adds money only within one currency, and says what it left out', () => {
    const euro = { ...FOOD, currency: 'EUR' };
    expect(buildBillsFace(input([RENT, euro]), TUESDAY)).toMatchObject({
      figure: { value: 2, currency: null, unit: 'bills' },
      line: 'due this week',
      note: 'They are in more than one currency, so they are not added up.',
    });
    const blank = { ...FOOD, amount: null };
    expect(buildBillsFace(input([RENT, blank]), TUESDAY)).toMatchObject({
      figure: { value: 4200, currency: 'USD' },
      note: '1 of them has no amount recorded.',
    });
    expect(buildBillsFace(input([{ ...RENT, currency: null }]), TUESDAY)).toMatchObject({
      figure: { value: 1, currency: null, unit: 'bill' },
      note: 'No amount is recorded on them, so there is no total.',
    });
  });

  it('falls back to active non-payroll recurring schedules when no vendor invoices are recorded', () => {
    const schedules: RecurringBillScheduleLike[] = [
      { id: 'r1', name: 'Office Lease', amount: 483561, frequency: 'monthly', due_day: 12, category: 'rent', status: 'active' },
      { id: 'r2', name: 'Utilities', amount: 116439, frequency: 'monthly', due_day: 1, category: 'utilities', status: 'active' },
      { id: 'r3', name: 'ADP Payroll', amount: 13816869, frequency: 'biweekly', due_day: 15, category: 'payroll', status: 'active' },
    ];
    const face = buildBillsFace(input([], 'ready', schedules), TUESDAY);
    expect(face).toMatchObject({
      state: 'ready',
      count: 2,
      figure: { value: 6000, currency: 'USD', unit: '/ mo' },
      nextDue: '2026-11-12',
      line: '2 recurring schedules · next due November 12',
    });
    expect(face.days[2]).toMatchObject({ date: '2026-11-12', count: 1, share: 1 });
  });

  it('is empty when no bill is owed and no recurring bills exist, and never empty for a failed or pending read', () => {
    expect(buildBillsFace(input([]), TUESDAY).line).toBe('No bills are recorded yet.');
    expect(buildBillsFace(input([PAID, REJECTED]), TUESDAY)).toMatchObject({
      state: 'empty',
      count: null,
      line: 'Every recorded bill is paid or closed.',
    });
    expect(buildBillsFace(input([RENT], 'error'), TUESDAY)).toMatchObject({
      state: 'error',
      count: null,
      nextDue: null,
    });
    expect(buildBillsFace(input([], 'loading'), TUESDAY).state).toBe('loading');
    expect(buildBillsFace(input([], 'idle'), TUESDAY).state).toBe('loading');
  });

  it('writes a due date the way a person says it', () => {
    expect(dueLabel('2026-11-20')).toBe('November 20');
  });
});
