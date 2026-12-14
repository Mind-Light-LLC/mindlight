// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  GENESIS_MAX_COLUMNS,
  GENESIS_MAX_SHEET_BYTES,
  GENESIS_MAX_SHEET_ROWS,
} from './genesisTypes';
import { readSheetColumns } from './readSheetColumns';

function makeCsvFile(name: string, content: string): File {
  return new File([content], name, { type: 'text/csv' });
}

function makeXlsxFile(name: string, sheetName: string, rows: unknown[][]): File {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new File([bytes], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

describe('readSheetColumns', () => {
  it('reads CSV headers, infers types and audiences, and deduplicates headers', async () => {
    const csv = [
      'Name,Phone,Units open,Status,Name',
      'Oakwood,510-555-0101,4,Active,Alt 1',
      'Harbor,510-555-0102,2,Paused,Alt 2',
      'Bayside,510-555-0103,3,Active,Alt 3',
      'Elm,510-555-0104,1,Active,Alt 4',
    ].join('\n');

    const result = await readSheetColumns(makeCsvFile('landlords.csv', csv));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.preview.fileName).toBe('landlords.csv');
    expect(result.preview.rowCount).toBe(4);
    expect(result.preview.columns.map((c) => c.header)).toEqual([
      'Name',
      'Phone',
      'Units open',
      'Status',
      'Name (2)',
    ]);
    expect(result.preview.columns[1]).toMatchObject({ type: 'phone', audience: 'staff_and_up' });
    expect(result.preview.columns[2]).toMatchObject({ type: 'number', audience: 'all_allowed' });
    expect(result.preview.columns[3]).toMatchObject({
      type: 'choice',
      choiceOptions: ['Active', 'Paused'],
    });
    expect(JSON.stringify(result.preview)).not.toContain('510-555-0101');
  });

  it('reads first non-empty worksheet from an Excel workbook and preserves sheetName', async () => {
    const file = makeXlsxFile('Landlords.xlsx', 'Sheet1', [
      ['Name', 'Last contact', 'Notes'],
      ['Oakwood', '2026-10-01', 'Long note '.repeat(12)],
      ['Harbor', '2026-10-02', 'Another long note '.repeat(10)],
    ]);

    const result = await readSheetColumns(file);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.preview.sheetName).toBe('Sheet1');
    expect(result.preview.rowCount).toBe(2);
    expect(result.preview.columns[1].type).toBe('date');
    expect(result.preview.columns[2]).toMatchObject({
      type: 'long_text',
      audience: 'directors_and_up',
    });
  });

  it('rejects files over 5 MB, unsupported extensions, and empty sheets', async () => {
    const bigFile = new File([new Uint8Array(GENESIS_MAX_SHEET_BYTES + 1)], 'huge.csv', {
      type: 'text/csv',
    });
    expect(await readSheetColumns(bigFile)).toEqual({ ok: false, reason: 'too_large' });

    const pdf = new File(['%PDF-1.4'], 'notes.pdf', { type: 'application/pdf' });
    expect(await readSheetColumns(pdf)).toEqual({ ok: false, reason: 'unsupported' });

    const empty = makeCsvFile('empty.csv', '   \n   ');
    expect(await readSheetColumns(empty)).toEqual({ ok: false, reason: 'empty' });
  });

  it('caps columns at 40 and rows at 10,000 while reporting truncation', async () => {
    const headers = Array.from({ length: GENESIS_MAX_COLUMNS + 3 }, (_, i) => `Col ${i + 1}`);
    const row = Array.from({ length: GENESIS_MAX_COLUMNS + 3 }, () => 'val');
    const csv = [headers.join(','), row.join(',')].join('\n');

    const colResult = await readSheetColumns(makeCsvFile('wide.csv', csv));
    expect(colResult.ok).toBe(true);
    if (!colResult.ok) return;
    expect(colResult.columnsTruncated).toBe(true);
    expect(colResult.totalColumnCount).toBe(GENESIS_MAX_COLUMNS + 3);
    expect(colResult.preview.columns).toHaveLength(GENESIS_MAX_COLUMNS);

    const manyRows = [
      'A,B',
      ...Array.from({ length: GENESIS_MAX_SHEET_ROWS + 5 }, (_, i) => `r${i},1`),
    ].join('\n');
    const rowResult = await readSheetColumns(makeCsvFile('tall.csv', manyRows));
    expect(rowResult.ok).toBe(true);
    if (!rowResult.ok) return;
    expect(rowResult.rowsTruncated).toBe(true);
    expect(rowResult.preview.rowCount).toBe(GENESIS_MAX_SHEET_ROWS);
  });
});
