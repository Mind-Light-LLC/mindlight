import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  parseFullSpreadsheetBytes,
  sheetTabButtonStyle,
  slicePagedSheet,
} from './officeSpreadsheetPaging';

describe('officeSpreadsheetPaging', () => {
  it('parses multi-sheet workbooks beyond 200 rows and preserves empty middle cells by coordinate', async () => {
    const wb = XLSX.utils.book_new();
    const ledgerRows: Array<Array<string | number>> = [['Line', 'Description', 'GL', 'Amount']];
    for (let i = 1; i <= 260; i += 1) {
      ledgerRows.push([i, `Expense ${i}`, '', `$${i * 10}`]);
    }
    const ws1 = XLSX.utils.aoa_to_sheet(ledgerRows);
    delete ws1['C2'];
    XLSX.utils.book_append_sheet(wb, ws1, 'Ledger');

    const ws2 = XLSX.utils.aoa_to_sheet([
      ['Grant', 'Award'],
      ['Cal OES', '$125,000'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws2, 'Grants');

    const wsEmpty = XLSX.utils.aoa_to_sheet([[]]);
    XLSX.utils.book_append_sheet(wb, wsEmpty, 'Blank');

    const bytes = new Uint8Array(
      XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer,
    );
    const parsed = await parseFullSpreadsheetBytes(
      bytes,
      'Budget.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.sheets).toHaveLength(3);
    expect(parsed?.sheets[0].totalRows).toBe(261);
    expect(parsed?.sheets[0].rows[1]).toEqual(['1', 'Expense 1', '', '$10']);
    expect(parsed?.sheets[1].name).toBe('Grants');
    expect(parsed?.sheets[2]).toEqual({ name: 'Blank', rows: [], totalRows: 0, totalCols: 0 });
  });

  it('parses TSV text bytes and returns null on empty or corrupt inputs', async () => {
    expect(await parseFullSpreadsheetBytes(new Uint8Array(0), 'empty.csv', 'text/csv')).toBeNull();

    const tsvBytes = new TextEncoder().encode('Account\tCode\tAmount\nRent\t5100\t$4,500\n');
    const parsed = await parseFullSpreadsheetBytes(tsvBytes, 'gl.tsv', 'text/tab-separated-values');
    expect(parsed?.sheets[0].rows).toEqual([
      ['Account', 'Code', 'Amount'],
      ['Rent', '5100', '$4,500'],
    ]);
  });

  it('slices paged sheets accurately and computes selected vs unselected tab button styles', () => {
    const emptySlice = slicePagedSheet(undefined, 200, 40);
    expect(emptySlice).toEqual({
      headerRow: [],
      bodyRows: [],
      shownRows: 0,
      hiddenRows: 0,
      hiddenCols: 0,
    });

    const rows = Array.from({ length: 250 }, (_, idx) =>
      idx === 0 ? ['Col1', 'Col2', 'Col3'] : [`R${idx}`, `V${idx}`, `X${idx}`],
    );
    const firstPage = slicePagedSheet({ name: 'Data', rows, totalRows: 250, totalCols: 3 }, 200, 2);
    expect(firstPage.headerRow).toEqual(['Col1', 'Col2']);
    expect(firstPage.bodyRows).toHaveLength(199);
    expect(firstPage.shownRows).toBe(200);
    expect(firstPage.hiddenRows).toBe(50);
    expect(firstPage.hiddenCols).toBe(1);

    expect(sheetTabButtonStyle(true).fontWeight).toBe(700);
    expect(sheetTabButtonStyle(false).fontWeight).toBe(500);
  });
});
