import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import {
  SPREADSHEET_UPLOAD_ACCEPT,
  isExcelWorkbookFile,
  readMultiSheetWorkbook,
  readWorkbookFirstSheetCsv,
} from './workbookReader';

function buildWorkbookFile(
  sheets: Array<{
    name: string;
    rows: Array<Array<string | number>>;
    formulas?: Array<{ ref: string; formula: string; cachedValue: number; numFmt?: string }>;
  }>,
  fileName = 'QuickBooks_Donors.xlsx',
  bookType: 'xlsx' | 'ods' = 'xlsx',
): File {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    for (const f of s.formulas ?? []) {
      ws[f.ref] = {
        t: 'n',
        v: f.cachedValue,
        f: f.formula,
        ...(f.numFmt ? { z: f.numFmt } : {}),
      };
    }
    XLSX.utils.book_append_sheet(wb, ws, s.name);
  }
  const bytes = XLSX.write(wb, { type: 'array', bookType }) as ArrayBuffer;
  const mime =
    bookType === 'ods'
      ? 'application/vnd.oasis.opendocument.spreadsheet'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return new File([bytes], fileName, { type: mime });
}

describe('workbookReader', () => {
  it('exposes the full CSV, TSV, Excel, and ODS MIME/extension accept string', () => {
    expect(SPREADSHEET_UPLOAD_ACCEPT).toContain(
      '.csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(SPREADSHEET_UPLOAD_ACCEPT).toContain('.tsv');
    expect(SPREADSHEET_UPLOAD_ACCEPT).toContain('.ods');
  });

  it('detects .xlsx, .xls, and .ods workbooks without misclassifying .csv or .tsv files', () => {
    expect(isExcelWorkbookFile({ name: 'donors.xlsx', type: '' })).toBe(true);
    expect(isExcelWorkbookFile({ name: 'legacy.xls', type: 'application/vnd.ms-excel' })).toBe(
      true,
    );
    expect(
      isExcelWorkbookFile({
        name: 'budget.ods',
        type: 'application/vnd.oasis.opendocument.spreadsheet',
      }),
    ).toBe(true);
    expect(isExcelWorkbookFile({ name: 'windows.csv', type: 'application/vnd.ms-excel' })).toBe(
      false,
    );
    expect(isExcelWorkbookFile({ name: 'export.tsv', type: 'text/tab-separated-values' })).toBe(
      false,
    );
    expect(isExcelWorkbookFile({ name: 'plain.csv', type: 'text/csv' })).toBe(false);
  });

  it('skips empty cover sheets and QuickBooks banner rows to extract the first non-empty donor table', async () => {
    const file = buildWorkbookFile([
      { name: 'Cover', rows: [[], ['   ']] },
      {
        name: 'QuickBooks Export',
        rows: [
          ['Asian Pacific Community Counseling'],
          ['Donor Gift Detail - FY2026'],
          ['First Name', 'Last Name', 'Email Address', 'Gift Amount', 'Gift Date'],
          ['Mei', 'Lin', 'mei@example.org', '$1,250.00', '2026-09-15'],
          ['Arjun', 'Patel', 'arjun@example.org', '$500.00', '2026-10-01'],
        ],
      },
    ]);

    const csv = await readWorkbookFirstSheetCsv(file);
    const parsed = Papa.parse<Record<string, string>>(csv, {
      header: true,
      skipEmptyLines: true,
    });

    expect(parsed.meta.fields).toEqual([
      'First Name',
      'Last Name',
      'Email Address',
      'Gift Amount',
      'Gift Date',
    ]);
    expect(parsed.data).toEqual([
      {
        'First Name': 'Mei',
        'Last Name': 'Lin',
        'Email Address': 'mei@example.org',
        'Gift Amount': '$1,250.00',
        'Gift Date': '2026-09-15',
      },
      {
        'First Name': 'Arjun',
        'Last Name': 'Patel',
        'Email Address': 'arjun@example.org',
        'Gift Amount': '$500.00',
        'Gift Date': '2026-10-01',
      },
    ]);
  });

  it('reads all 19 non-empty worksheets across a multi-tab budget workbook and preserves cellRefs and formulas', async () => {
    const sheetSpecs = [
      { name: 'Blank Cover', rows: [[], ['   ']] },
      ...Array.from({ length: 19 }, (_, idx) => ({
        name: `Program ${idx + 1}`,
        rows: [
          ['Line Item', 'GL Code', 'Annual Budget'],
          [`Personnel ${idx + 1}`, 5000 + idx, 80000 + idx * 1000],
          [`Operations ${idx + 1}`, 6000 + idx, 20000 + idx * 500],
          ['Subtotal', '', 0],
        ] as Array<Array<string | number>>,
        formulas: [
          {
            ref: 'C4',
            formula: 'SUM(C2:C3)',
            cachedValue: 100000 + idx * 1500,
            numFmt: '$#,##0',
          },
        ],
      })),
    ];

    const file = buildWorkbookFile(sheetSpecs, 'APCC_FY26_Budget_19Tabs.xlsx');
    const result = await readMultiSheetWorkbook(file);

    expect(result.isMultiSheet).toBe(true);
    expect(result.totalSheets).toBe(19);
    expect(result.skippedEmptySheets).toEqual(['Blank Cover']);
    expect(result.sheets[0].sheetName).toBe('Program 1');
    expect(result.sheets[18].sheetName).toBe('Program 19');
    expect(result.totalNonEmptyRows).toBe(19 * 4);

    const tab19FormulaCell = result.sheets[18].cells.find((c) => c.cellRef === 'C4');
    expect(tab19FormulaCell).toEqual({
      cellRef: 'C4',
      rowNumber: 4,
      colIndex: 2,
      value: '$127,000',
      rawValue: 127000,
      formula: 'SUM(C2:C3)',
    });
  });

  it('detects stacked sub-tables separated by blank rows or header-shape transitions on a single sheet', async () => {
    const stackedRows: Array<Array<string | number>> = [
      ['APCC FY26 Staffing Schedule'],
      ['Name', 'Title', 'Pay + Benefits', 'Time Allocation'],
      ['Mei Lin', 'Executive Director', '$115,000', '100%'],
      ['Arjun Patel', 'Clinical Supervisor', '$92,000', '80%'],
      ['', '', '', ''],
      ['', '', '', ''],
      ['Account', 'Code', 'Budget'],
      ['Occupancy & Rent', '5100', '$48,000'],
      ['Client Assistance', '5200', '$32,500'],
      ['Program Supplies', '5300', '$14,200'],
    ];

    const file = buildWorkbookFile([{ name: 'Combined Budget', rows: stackedRows }]);
    const parsed = await readMultiSheetWorkbook(file);

    expect(parsed.sheets).toHaveLength(1);
    const sheet = parsed.sheets[0];
    expect(sheet.totalRows).toBe(10);
    expect(sheet.nonEmptyRows).toBe(8);
    expect(sheet.detectedTables).toHaveLength(2);

    expect(sheet.detectedTables[0]).toMatchObject({
      tableId: 'table-1',
      title: 'APCC FY26 Staffing Schedule',
      startRow: 2,
      endRow: 4,
      headers: ['Name', 'Title', 'Pay + Benefits', 'Time Allocation'],
      rowCount: 2,
    });
    expect(sheet.detectedTables[0].rows[0]).toEqual({
      Name: 'Mei Lin',
      Title: 'Executive Director',
      'Pay + Benefits': '$115,000',
      'Time Allocation': '100%',
    });

    expect(sheet.detectedTables[1]).toMatchObject({
      tableId: 'table-2',
      title: 'Table 2: Account / Code',
      startRow: 7,
      endRow: 10,
      headers: ['Account', 'Code', 'Budget'],
      rowCount: 3,
    });
    expect(sheet.detectedTables[1].rows[2]).toEqual({
      Account: 'Program Supplies',
      Code: '5300',
      Budget: '$14,200',
    });

    const contiguousRows: Array<Array<string | number>> = [
      ['Name', 'Title', 'Pay + Benefits', 'Time Allocation'],
      ['Mei Lin', 'Executive Director', '$115,000', '100%'],
      ['Account', 'Code', 'Budget'],
      ['Occupancy & Rent', '5100', '$48,000'],
    ];
    const contiguousParsed = await readMultiSheetWorkbook(
      buildWorkbookFile([{ name: 'Contiguous', rows: contiguousRows }]),
    );
    expect(contiguousParsed.sheets[0].detectedTables).toHaveLength(2);
    expect(contiguousParsed.sheets[0].detectedTables[1].headers).toEqual([
      'Account',
      'Code',
      'Budget',
    ]);
  });

  it('reads .ods, .csv, and .tsv files through readMultiSheetWorkbook', async () => {
    const odsFile = buildWorkbookFile(
      [
        {
          name: 'ODS Grants',
          rows: [
            ['Funder', 'Award'],
            ['Cal OES', '$250,000'],
          ],
        },
      ],
      'grants.ods',
      'ods',
    );
    const odsParsed = await readMultiSheetWorkbook(odsFile);
    expect(odsParsed.sheets[0].sheetName).toBe('ODS Grants');
    expect(odsParsed.sheets[0].rows).toEqual([{ Funder: 'Cal OES', Award: '$250,000' }]);

    const tsvText = 'Vendor\tGL Code\tAmount\nCommunity Kitchen\t5410\t$4,250.00\n';
    const tsvFile = new File([tsvText], 'expenses.tsv', { type: 'text/tab-separated-values' });
    const tsvParsed = await readMultiSheetWorkbook(tsvFile);
    expect(tsvParsed.sheets).toHaveLength(1);
    expect(tsvParsed.sheets[0].headers).toEqual(['Vendor', 'GL Code', 'Amount']);
    expect(tsvParsed.sheets[0].rows).toEqual([
      { Vendor: 'Community Kitchen', 'GL Code': '5410', Amount: '$4,250.00' },
    ]);

    const csvText = 'Donor,Gift,City\n"Butler, Octavia","$1,250.00","Pasadena, CA"\n';
    const csvFile = new File([csvText], 'donors.csv', { type: 'text/csv' });
    const csvParsed = await readMultiSheetWorkbook(csvFile);
    expect(csvParsed.sheets[0].rows).toEqual([
      { Donor: 'Butler, Octavia', Gift: '$1,250.00', City: 'Pasadena, CA' },
    ]);
  });
});
