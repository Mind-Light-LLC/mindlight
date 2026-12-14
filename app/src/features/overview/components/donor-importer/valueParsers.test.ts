import { describe, expect, it } from 'vitest';

import { detectDateOrder, readDate, readMoney, type DateOrderEvidence } from './valueParsers';

const US: DateOrderEvidence = { order: 'mdy', certain: false, conflicting: false, slashed: true };
const DAY_FIRST: DateOrderEvidence = {
  order: 'dmy',
  certain: true,
  conflicting: false,
  slashed: true,
};
const MIXED: DateOrderEvidence = { order: 'mdy', certain: false, conflicting: true, slashed: true };
const YEAR = 2026;

describe('readMoney', () => {
  it.each([
    ['$1,200.00', 1200],
    ['1,234', 1234],
    ['1 200', 1200],
    ['USD 75', 75],
    ['75 USD', 75],
    ['+40', 40],
  ])('reads %s as %d', (raw, value) => {
    expect(readMoney(raw)).toEqual({ kind: 'ok', value });
  });

  it.each([
    ['(25.00)', -25],
    ['($25.00)', -25],
    ['-$50', -50],
    ['50.00-', -50],
  ])('reads the accounting negative %s as %d, never as a positive gift', (raw, value) => {
    expect(readMoney(raw)).toEqual({ kind: 'ok', value });
  });

  it('calls an empty cell missing, not zero', () => {
    expect(readMoney('   ')).toEqual({ kind: 'missing' });
    expect(readMoney(null)).toEqual({ kind: 'missing' });
  });

  it.each(['1.234,56', '12,50', 'n/a', '1,23', '(50'])('refuses %s rather than guessing', (raw) => {
    expect(readMoney(raw)).toEqual({ kind: 'unreadable', raw });
  });
});

describe('detectDateOrder', () => {
  it('reads day first when a first part is over 12', () => {
    expect(detectDateOrder(['05/03/2024', '25/03/2024'])).toMatchObject({
      order: 'dmy',
      certain: true,
      conflicting: false,
      slashed: true,
    });
  });

  it('reads month first when a second part is over 12', () => {
    expect(detectDateOrder(['05/03/2024', '03/25/2024'])).toMatchObject({
      order: 'mdy',
      certain: true,
    });
  });

  it('defaults to month first without proof, and says it had none', () => {
    expect(detectDateOrder(['05/03/2024', '01/02/2024'])).toMatchObject({
      order: 'mdy',
      certain: false,
    });
  });

  it('flags a column holding proof of both orders', () => {
    expect(detectDateOrder(['25/03/2024', '03/25/2024']).conflicting).toBe(true);
  });

  it('notices when a column has no slashed dates at all', () => {
    expect(detectDateOrder(['2024-03-05', '', null]).slashed).toBe(false);
  });
});

describe('readDate', () => {
  it('keeps an ISO date and the date part of a timestamp as written', () => {
    expect(readDate('2024-03-05', US, YEAR)).toEqual({ kind: 'ok', value: '2024-03-05' });
    expect(readDate('2024-03-05T23:30:00-08:00', US, YEAR)).toEqual({
      kind: 'ok',
      value: '2024-03-05',
    });
  });

  it('reads a slashed date in the order its column proved', () => {
    expect(readDate('05/03/2024', US, YEAR)).toEqual({ kind: 'ok', value: '2024-05-03' });
    expect(readDate('05/03/2024', DAY_FIRST, YEAR)).toEqual({ kind: 'ok', value: '2024-03-05' });
  });

  it('in a mixed column reads only the values that prove their own order', () => {
    expect(readDate('25/03/2024', MIXED, YEAR)).toEqual({ kind: 'ok', value: '2024-03-25' });
    expect(readDate('03/25/2024', MIXED, YEAR)).toEqual({ kind: 'ok', value: '2024-03-25' });
    expect(readDate('05/03/2024', MIXED, YEAR)).toEqual({ kind: 'unreadable', raw: '05/03/2024' });
  });

  it('refuses a month 13 instead of writing a date the database rejects', () => {
    expect(readDate('13/02/2024', US, YEAR)).toEqual({ kind: 'unreadable', raw: '13/02/2024' });
    expect(readDate('02/30/2024', US, YEAR)).toEqual({ kind: 'unreadable', raw: '02/30/2024' });
  });

  it('puts two-digit years in this century unless that is the future', () => {
    expect(readDate('3/5/24', US, YEAR)).toEqual({ kind: 'ok', value: '2024-03-05' });
    expect(readDate('3/5/98', US, YEAR)).toEqual({ kind: 'ok', value: '1998-03-05' });
  });

  it('reads an Excel serial day', () => {
    expect(readDate('45356', US, YEAR)).toEqual({ kind: 'ok', value: '2024-03-05' });
  });

  it('reads named months without the browser clock', () => {
    expect(readDate('Mar 5, 2024', US, YEAR)).toEqual({ kind: 'ok', value: '2024-03-05' });
    expect(readDate('5 March 2024', US, YEAR)).toEqual({ kind: 'ok', value: '2024-03-05' });
    expect(readDate('05-Mar-24', US, YEAR)).toEqual({ kind: 'ok', value: '2024-03-05' });
  });

  it('calls an empty cell missing and anything else unreadable', () => {
    expect(readDate('', US, YEAR)).toEqual({ kind: 'missing' });
    expect(readDate('next Tuesday', US, YEAR)).toEqual({ kind: 'unreadable', raw: 'next Tuesday' });
    expect(readDate('2099-01-01', US, YEAR)).toEqual({ kind: 'unreadable', raw: '2099-01-01' });
  });
});
