import { describe, expect, it } from 'vitest';
import { exportFixture, paragraph, tableNode } from './reportDocument/fixture.testData';
import { letterheadFrom } from './reportStandards';
import { cellValue, reportWorkbookSheets, sheetName } from './reportWorkbook';

describe('report workbook sheets', () => {
  it('lists every figure as a value with its state, role and how it was read', () => {
    const revision = exportFixture();
    const [figures] = reportWorkbookSheets(revision);
    expect(figures.name).toBe('Figures');
    expect(figures.rows[0]).toEqual([
      'Example nonprofit',
      'Quarterly grant report',
      'Version 1',
      'Saved 2026-09-09T12:00:00Z',
    ]);
    expect(figures.rows[3]).toEqual([
      'Figure',
      'Value',
      'Unit',
      'Currency',
      'State',
      'Role',
      'As of',
      'How it was read',
    ]);
    expect(figures.rows[4]).toEqual([
      'Spending in period',
      0,
      'money',
      'USD',
      'complete',
      'actual',
      null,
      'Sum of attributed expenses in the reporting period.',
    ]);
  });

  it('keeps a withheld figure blank, never zero, and lists its gaps', () => {
    const revision = exportFixture();
    const metric = revision.doc.attrs.reporting.metrics[0];
    metric.value = null;
    metric.state = 'missing';
    metric.provenance.gaps = [
      { severity: 'blocking', statement: 'No expenses are attributed.', remedy: 'Attribute them.' },
    ];
    const [figures] = reportWorkbookSheets(revision);
    expect(figures.rows[4][1]).toBeNull();
    expect(figures.rows[4][4]).toBe('missing');
    expect(figures.rows.at(-1)).toEqual([
      'Spending in period',
      'blocking',
      'No expenses are attributed.',
      'Attribute them.',
    ]);
  });

  it('turns each document table into a sheet named for its section, with numbers as numbers', () => {
    const revision = exportFixture();
    revision.doc.content = [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Budget vs actual' }],
      },
      paragraph('Spending by category.'),
      tableNode(3),
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Budget vs actual' }],
      },
      tableNode(1),
    ];
    const sheets = reportWorkbookSheets(revision);
    expect(sheets.map((s) => s.name)).toEqual([
      'Figures',
      'Budget vs actual',
      'Budget vs actual 2',
      'Sources',
    ]);
    expect(sheets[1].rows[0]).toEqual(['Category', 'Amount']);
    expect(sheets[1].rows[1]).toEqual(['Program expense 1', null]);
    expect(sheets[1].rows[2]).toEqual(['Program expense 2', 1.25]);
    expect(sheets[1].rows[3]).toEqual(['Program expense 3', 2.25]);
  });

  it('carries the sources, the template and the letterhead footer', () => {
    const revision = exportFixture();
    const letterhead = letterheadFrom({
      name: 'Riverbend Community Kitchen',
      ein: '00-0000000',
      report_standards: { footer: { unaudited: true } },
    });
    const sheets = reportWorkbookSheets(revision, letterhead);
    const sources = sheets.at(-1)!;
    expect(sources.name).toBe('Sources');
    expect(sheets[0].rows[0][0]).toBe('Riverbend Community Kitchen');
    expect(sources.rows[1]).toEqual([
      'source-1',
      'transaction-1',
      'transaction_date',
      'complete',
      '2026-09-09T11:00:00Z',
      'receipt-1',
    ]);
    const text = JSON.stringify(sources.rows);
    expect(text).toContain('Template grant-progress v1, Example funder');
    expect(text).toContain('Unaudited management report.');
    expect(text).toContain('report-1 / checkpoint-1, revision 1');
    expect(text).toContain('never zero');
  });

  it('leaves the saved revision untouched', () => {
    const revision = exportFixture();
    const original = structuredClone(revision);
    reportWorkbookSheets(revision);
    expect(revision).toEqual(original);
  });
});

describe('cell values', () => {
  it.each([
    ['1,234.50', 1234.5],
    ['$12,500', 12500],
    ['(9,000)', -9000],
    ['-42', -42],
    ['0', 0],
    ['', null],
    ['   ', null],
    ['5.5%', '5.5%'],
    ['Q2 2026', 'Q2 2026'],
    ['1,2,3', 123],
  ])('reads %j as %j', (raw, expected) => {
    expect(cellValue(raw)).toBe(expected);
  });
});

describe('sheet names', () => {
  it('strips the characters Excel refuses, caps the length and keeps names unique', () => {
    const taken = new Set<string>();
    expect(sheetName('Budget: FY26 [draft] / final?', taken)).toBe('Budget  FY26  draft    final');
    expect(sheetName('a'.repeat(40), taken)).toBe('a'.repeat(28));
    expect(sheetName('a'.repeat(40), taken)).toBe(`${'a'.repeat(26)} 2`);
    expect(sheetName('a'.repeat(40), taken)).toBe(`${'a'.repeat(26)} 3`);
    expect(sheetName('   ', taken)).toBe('Sheet');
    expect(sheetName('sheet', taken)).toBe('sheet 2');
  });
});
