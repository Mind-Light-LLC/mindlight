import { describe, expect, it } from 'vitest';
import {
  inferColumnType,
  inferCsvStore,
  parseCsv,
  sanitizeCell,
  toColumnKeys,
} from './csvStoreInference';

describe('csvStoreInference', () => {
  it('parses quoted fields, CRLF, BOM, and embedded newlines', () => {
    const rows = parseCsv('\uFEFFName,Note\r\n"Smith, Ann","said ""hi""\nthen left"\r\n\r\n');
    expect(rows).toEqual([
      ['Name', 'Note'],
      ['Smith, Ann', 'said "hi"\nthen left'],
    ]);
  });

  it('infers currency, number, date, status, and text deterministically', () => {
    expect(inferColumnType('Gift', ['$1,200.00', '$35', '($10.50)'])).toBe('currency');
    expect(inferColumnType('Grant amount', ['1200', '350.5'])).toBe('currency');
    expect(inferColumnType('Households', ['12', '1,204', '7'])).toBe('number');
    expect(inferColumnType('Due', ['2026-01-31', '3/4/2026', '12/31/26'])).toBe('date');
    expect(inferColumnType('Stage', ['Open', 'Won', 'open', 'Lost', 'Won', 'Open'])).toBe('status');
    expect(inferColumnType('Notes', ['Called back', 'Left voicemail', 'Sent packet'])).toBe('text');
    expect(inferColumnType('Empty', ['', ''])).toBe('text');
    expect(inferColumnType('Bad date', ['2026-02-30', '2026-01-01'])).toBe('text');
  });

  it('neutralizes formula injection, derives keys, and builds typed rows', () => {
    expect(sanitizeCell('=HYPERLINK("x")')).toBe('HYPERLINK("x")');
    expect(sanitizeCell('@SUM(A1)')).toBe('SUM(A1)');
    expect(sanitizeCell('-42.5')).toBe('-42.5');
    expect(sanitizeCell('  a\u0007b  ')).toBe('ab');
    expect(toColumnKeys(['First Name', 'first name', '2026 Total', ''])).toEqual([
      'first_name',
      'first_name_2',
      'c_2026_total',
      'column_4',
    ]);
    const csv =
      'Donor,Amount,Date,Stage\nAnn,$50,2026-01-02,Open\n,,,\nBo,"$1,000.00",1/5/2026,Won\nCy,$5,2026-02-01,Open\nDi,$7,2026-02-02,Won';
    const out = inferCsvStore(csv, { maxRows: 4 });
    expect(out.columns.map((c) => c.type)).toEqual(['text', 'currency', 'date', 'status']);
    expect(out.rows[1]).toEqual({ donor: 'Bo', amount: 1000, date: '2026-01-05', stage: 'Won' });
    expect(out.skippedRowCount).toBe(1);
    expect(out.truncated).toBe(true);
  });
});
