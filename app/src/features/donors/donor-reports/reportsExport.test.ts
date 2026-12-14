import { describe, it, expect } from 'vitest';
import { exportFilename, lapsedCsv, statementsCsv, ytdGiftsCsv } from './reportsExport';
import type { DonorStatement, LapsedDonor } from './reportsSeries';

const LAPSED: LapsedDonor[] = [
  {
    key: 'b@x.com',
    name: 'Bea',
    email: 'b@x.com',
    lifetimeTotal: 550,
    giftCount: 2,
    lastGift: '2025-06-01',
    lastGiftYear: 2025,
  },
  {
    key: 'name:no date',
    name: 'No Date',
    email: '',
    lifetimeTotal: 10,
    giftCount: 1,
    lastGift: null,
    lastGiftYear: null,
  },
];

const STATEMENT: DonorStatement = {
  key: 'a@x.com',
  name: 'Ada',
  email: 'a@x.com',
  year: 2025,
  total: 200,
  giftCount: 1,
  firstGift: '2025-03-01',
  lastGift: '2025-03-01',
  gifts: [{ id: 'a2', date: '2025-03-01', amount: 200, designation: 'Spring' }],
};

describe('lapsedCsv', () => {
  it('carries the same figures the screen shows, in rank order', () => {
    const lines = lapsedCsv(LAPSED).split('\n');
    expect(lines[0]).toBe(
      '"Donor","Email","Lifetime given","Gift count","Last gift date","Last gift year"',
    );
    expect(lines[1]).toBe('"Bea","b@x.com","550.00","2","Jun 1, 2025","2025"');
  });

  it('leaves a missing date empty instead of inventing one', () => {
    expect(lapsedCsv(LAPSED).split('\n')[2]).toBe('"No Date","","10.00","1","",""');
  });
});

describe('statementsCsv', () => {
  it('states on every row that no deductible amount is recorded', () => {
    const lines = statementsCsv([STATEMENT]).split('\n');
    expect(lines[0]).toContain('"Deductible amount recorded"');
    expect(lines[1]).toBe(
      '"Ada","a@x.com","2025","200.00","1","Mar 1, 2025","Mar 1, 2025","none recorded; full gift amount shown"',
    );
  });

  it('never asserts that an amount is deductible', () => {
    expect(statementsCsv([STATEMENT]).toLowerCase()).not.toContain('tax deductible');
  });
});

describe('exportFilename', () => {
  it('stamps the export with the day it was taken', () => {
    expect(exportFilename('lybunt', 2026, new Date('2026-08-05T12:00:00Z'))).toBe(
      'lybunt_2026_2026-08-05.csv',
    );
  });
});

describe('ytdGiftsCsv', () => {
  it('serializes chronological YTD gift ledger rows with donor YTD totals', () => {
    const lines = ytdGiftsCsv([
      {
        donorName: 'Ada Lovelace',
        donorEmail: 'ada@example.org',
        amount: 1500,
        date: '2026-11-02',
        designation: 'Youth Arts',
        donorYtdTotal: 1580,
      },
    ]).split('\n');
    expect(lines[0]).toBe(
      '"Date received","Donor","Email","Gift amount","Designation","Donor YTD total"',
    );
    expect(lines[1]).toBe(
      '"Nov 2, 2026","Ada Lovelace","ada@example.org","1500.00","Youth Arts","1580.00"',
    );
  });
});
