import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';

import { buildImportPlan } from './importPlan';
import { proposeMapping } from './mappingEngine';
import { padRowsToHeaders } from './rowMapper';

/** Parses the way DonorImporter does: blank lines kept, every row given every header. */
function planFor(csv: string) {
  const parsed = Papa.parse<Record<string, unknown>>(csv, { header: true, skipEmptyLines: false });
  const headers = parsed.meta.fields ?? [];
  const rows = padRowsToHeaders(parsed.data, headers);
  const { mapping } = proposeMapping(headers, rows);
  return { mapping, plan: buildImportPlan(rows, mapping, { currentYear: 2026 }) };
}

// The audit fixture (.factory/patches/csv-import-2026-09-27/fixtures/lgl_gifts.csv):
// nine gift rows from six people, as a Little Green Light gift export writes them.
const LGL_GIFTS = [
  'LGL Constituent ID,First Name,Last Name,Email Address,Gift Amount,Gift Date,Campaign,Fund,LGL Gift ID,Address Line 2,Country',
  '1001,Rosa,Alvarez,,100.00,2023-03-02,Spring Appeal,General,G-1,Apt 4,USA',
  '1001,Rosa,Alvarez,,150.00,2024-03-05,Spring Appeal,General,G-2,Apt 4,USA',
  '1001,Rosa,Alvarez,,200.00,2025-03-01,Spring Appeal,General,G-3,Apt 4,USA',
  '1002,Jose,Garcia,,50.00,2024-06-01,Gala,General,G-4,,USA',
  '1003,Jose,Garcia,,75.00,2024-06-01,Gala,General,G-5,,USA',
  '1004,Mei,Chen,mei@example.org,500.00,2024-11-20,Year End,Scholarships,G-6,,USA',
  '1004,Mei,Chen,MEI@example.org ,500.00,2025-11-18,Year End,Scholarships,G-7,,USA',
  '1005,Ade,Okafor,,(25.00),2025-01-10,Year End,General,G-8,,USA',
  '1006,Sam,Lee,,40.00,,Year End,General,G-9,,USA',
  '',
].join('\n');

describe('buildImportPlan on an LGL gift export', () => {
  const { plan } = planFor(LGL_GIFTS);

  it('writes the seven real gifts and holds the refund and the undated gift by row number', () => {
    expect(plan.writableRows.map((row) => row.rowNumber)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(plan.notImported).toEqual([
      { rowNumber: 9, reasons: ['refund_or_adjustment'], amount: -25 },
      { rowNumber: 10, reasons: ['no_gift_date'], amount: 40 },
    ]);
  });

  it('finds four donors: Rosa once with three gifts, the two Jose Garcias apart', () => {
    expect(plan.donors).toHaveLength(4);
    const rosa = plan.donors.find((donor) => donor.constituentIds.includes('1001'));
    expect(rosa?.rowIndexes).toHaveLength(3);
    const garcias = plan.donors.filter((donor) => donor.contact.last_name === 'Garcia');
    expect(garcias.map((donor) => donor.constituentIds)).toEqual([['1002'], ['1003']]);
  });

  it('sends every mapped detail and invents none', () => {
    const first = plan.payloads[0];
    expect(first).toMatchObject({
      constituent_id: '1001',
      constituent_ids: ['1001'],
      address_line2: 'Apt 4',
      address_country: 'USA',
      donor_email: null,
      created_at: '2023-03-02',
      external_id: 'gift:G-1',
    });
    expect(plan.payloads.map((payload) => payload.donor_name)).not.toContain('Anonymous');
  });

  it('lists the optional cells that could not be filled, per column', () => {
    expect(plan.gaps).toEqual([
      {
        field: 'donor_email',
        header: 'Email Address',
        emptyRows: [2, 3, 4, 5, 6],
        unreadableRows: [],
      },
      {
        field: 'address_line2',
        header: 'Address Line 2',
        emptyRows: [5, 6, 7, 8],
        unreadableRows: [],
      },
    ]);
  });
});

describe('buildImportPlan', () => {
  it('counts a blank row, keeps spreadsheet numbering, and ignores the final newline', () => {
    const { plan } = planFor(
      'Name,Email,Amount,Date\nAda,ada@x.org,10,2024-01-01\n,,,\nBob,bob@x.org,20,2024-01-02\n',
    );
    expect(plan.blankRowNumbers).toEqual([3]);
    expect(plan.writableRows.map((row) => row.rowNumber)).toEqual([2, 4]);
  });

  it('holds pledges, soft credits and in-kind gifts, and imports installments', () => {
    const { plan } = planFor(
      [
        'Name,Email,Amount,Date,Gift Type',
        'Ada,ada@x.org,500,2024-01-01,Pledge',
        'Ada,ada@x.org,100,2024-02-01,Installment',
        'Bob,bob@x.org,50,2024-02-02,Soft credit',
        'Cy,cy@x.org,80,2024-02-03,In kind',
        'Di,di@x.org,25,2024-02-04,Gift',
      ].join('\n'),
    );
    expect(plan.notImported.map((row) => row.reasons)).toEqual([
      ['pledge'],
      ['soft_credit'],
      ['in_kind'],
    ]);
    expect(plan.writableRows.map((row) => row.rowNumber)).toEqual([3, 6]);
  });

  it('holds a donorless row that equals everything else added up', () => {
    const { plan } = planFor(
      'Name,Amount,Date\nAda,10,2024-01-01\nBob,20,2024-01-02\n,30,2024-01-03',
    );
    expect(plan.notImported).toEqual([{ rowNumber: 4, reasons: ['totals_row'], amount: 30 }]);
  });

  it('reads a day-first date column by what the column proves', () => {
    const { plan } = planFor('Name,Amount,Date\nAda,10,05/03/2024\nBob,20,25/03/2024');
    expect(plan.payloads.map((payload) => payload.created_at)).toEqual([
      '2024-03-05',
      '2024-03-25',
    ]);
    expect(plan.dateOrders.created_at?.order).toBe('dmy');
  });

  it('notes an email cell that holds no address as a cell that could not be read', () => {
    const { plan } = planFor('Name,Email,Amount,Date\nAda,n/a,10,2024-01-01');
    expect(plan.gaps).toEqual([
      { field: 'donor_email', header: 'Email', emptyRows: [], unreadableRows: [2] },
    ]);
    expect(plan.writableRows).toHaveLength(1);
  });
});
