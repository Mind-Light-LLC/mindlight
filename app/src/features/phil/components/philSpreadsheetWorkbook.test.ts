import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  PHIL_SPREADSHEET_ACCEPT,
  createUploadFromWorkbook,
  parsePhilSpreadsheetFile,
  pillTabStyle,
  selectSubTableState,
  selectWorksheetState,
} from './philSpreadsheetWorkbook';

describe('philSpreadsheetWorkbook', () => {
  it('parses multi-sheet workbooks with formulas and stacked sub-tables and transitions state', async () => {
    expect(PHIL_SPREADSHEET_ACCEPT).toContain('.ods');
    expect(PHIL_SPREADSHEET_ACCEPT).toContain('.tsv');

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.aoa_to_sheet([
      ['Staffing Schedule'],
      ['Name', 'Role', 'Pay + Benefits'],
      ['Mei Lin', 'Director', '$115,000'],
      ['', '', ''],
      ['Operating GL'],
      ['Account', 'Code', 'Budget'],
      ['Occupancy', '5100', 48000],
      ['Supplies', '5200', 12000],
      ['Total', '', 0],
    ]);
    ws1['C9'] = { t: 'n', v: 60000, f: 'SUM(C7:C8)' };
    XLSX.utils.book_append_sheet(wb, ws1, 'FY26 Budget');

    const ws2 = XLSX.utils.aoa_to_sheet([
      ['Funder', 'Grant Amount'],
      ['Cal OES', '$250,000'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws2, 'Awards');

    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([bytes], 'APCC_Budget.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const parsed = await parsePhilSpreadsheetFile(file);
    expect(parsed.isMultiSheetWorkbook).toBe(true);
    expect(parsed.sheets).toHaveLength(2);
    expect(parsed.sheets[0].formulaCount).toBe(1);
    expect(parsed.sheets[0].detectedTables).toHaveLength(2);

    const initial = createUploadFromWorkbook(parsed);
    expect(initial).not.toBeNull();
    expect(initial?.selectedSheetName).toBe('FY26 Budget');
    expect(initial?.selectedTableId).toBe('table-1');
    expect(initial?.headers).toEqual(['Name', 'Role', 'Pay + Benefits']);

    const switchedTable = selectSubTableState(
      initial!,
      'FY26 Budget',
      parsed.sheets[0].detectedTables[1],
    );
    expect(switchedTable.selectedTableId).toBe('table-2');
    expect(switchedTable.headers).toEqual(['Account', 'Code', 'Budget']);

    const switchedSheet = selectWorksheetState(switchedTable, parsed.sheets[1]);
    expect(switchedSheet.selectedSheetName).toBe('Awards');
    expect(switchedSheet.selectedTableId).toBeUndefined();
    expect(switchedSheet.rows).toEqual([{ Funder: 'Cal OES', 'Grant Amount': '$250,000' }]);
  });

  it('parses TSV text files, returns null upload on empty workbooks, and computes pill styles', async () => {
    const emptyParsed = await parsePhilSpreadsheetFile(
      new File(['   '], 'empty.tsv', { type: 'text/tab-separated-values' }),
    );
    expect(emptyParsed.sheets).toEqual([]);
    expect(createUploadFromWorkbook(emptyParsed)).toBeNull();

    const tsvFile = new File(['Vendor\tAmount\nKitchen\t$950\n'], 'vendors.tsv', {
      type: 'text/tab-separated-values',
    });
    const tsvUpload = createUploadFromWorkbook(await parsePhilSpreadsheetFile(tsvFile));
    expect(tsvUpload?.rows).toEqual([{ Vendor: 'Kitchen', Amount: '$950' }]);

    expect(pillTabStyle(true).fontWeight).toBe(700);
    expect(pillTabStyle(false).fontWeight).toBe(500);
  });
});
