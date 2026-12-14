import { describe, expect, it } from 'vitest';

import { buildImportPlan } from './importPlan';
import { buildReconciliation } from './importReconciliation';
import { proposeMapping } from './mappingEngine';

function reconcile(rows: readonly Record<string, unknown>[]) {
  const proposal = proposeMapping(Object.keys(rows[0]), rows);
  const plan = buildImportPlan(rows, proposal.mapping, { currentYear: 2026 });
  return { proposal, plan, record: buildReconciliation(plan, proposal) };
}

const CLEAN_ROWS = [
  {
    'Donor Name': 'Ada Lovelace',
    'Primary Email': 'ada@example.org',
    Amount: '100.00',
    Date: '2024-01-05',
  },
  {
    'Donor Name': 'Grace Hopper',
    'Primary Email': 'grace@example.org',
    Amount: '250.50',
    Date: '2024-02-11',
  },
];

describe('buildReconciliation', () => {
  it('balances a clean file: every row is written and nothing is dropped', () => {
    const { record } = reconcile(CLEAN_ROWS);

    expect(record.reconciliation).toMatchObject({
      rows_in_file: 2,
      rows_to_write: 2,
      rows_not_imported: 0,
      balanced: true,
      amount_to_write: 350.5,
      amounts_balanced: true,
    });
    expect(record.canonical_totals).toEqual({ donors: 2, gifts: 2, amount: 350.5 });
    expect(record.warnings).toEqual([]);
  });

  it('holds back a totals row instead of importing it as a gift, and names it', () => {
    const rows = [
      ...CLEAN_ROWS,
      { 'Donor Name': 'TOTAL', 'Primary Email': '', Amount: '', Date: '' },
    ];
    const { record } = reconcile(rows);

    expect(record.reconciliation).toMatchObject({
      rows_in_file: 3,
      rows_to_write: 2,
      rows_not_imported: 1,
      balanced: true,
    });
    const held = record.warnings.find((w) => w.kind === 'totals_row');
    expect(held?.count).toBe(1);
    expect(held?.rows).toEqual([4]);
    expect(held?.message).toContain('Not imported');
  });

  it('always balances: written plus dropped equals the file', () => {
    const rows = [
      { Name: 'A', Amount: '10', Date: '2024-01-01' },
      { Name: 'B', Amount: 'n/a', Date: '2024-01-02' },
      { Name: 'C', Amount: '0', Date: '2024-01-03' },
      { Name: 'D', Amount: '-5', Date: '2024-01-04' },
      { Name: 'E', Amount: '20', Date: '2024-01-05' },
    ];
    const { record } = reconcile(rows);
    const {
      rows_in_file: inFile,
      rows_to_write: write,
      rows_not_imported: held,
    } = record.reconciliation;

    expect(write + held).toBe(inFile);
    expect(record.reconciliation.balanced).toBe(true);
    // 10 - 5 + 20 in the file = 30 to import + (0 - 5) held back.
    expect(record.reconciliation).toMatchObject({
      amount_in_file: 25,
      amount_to_write: 30,
      amount_not_imported: -5,
      unreadable_amounts: 1,
      amounts_balanced: true,
    });
  });

  it('warns that a repeated Gift ID will overwrite the earlier gift', () => {
    const rows = [
      { 'Donor Name': 'Ada', Amount: '100', 'Gift ID': 'G-1', Date: '2024-01-05' },
      { 'Donor Name': 'Grace', Amount: '250', 'Gift ID': 'G-1', Date: '2024-02-05' },
    ];
    const { plan, record } = reconcile(rows);

    expect(plan.payloads[0].external_id).toBe(plan.payloads[1].external_id);
    const warning = record.warnings.find((w) => w.kind === 'duplicate_gift_id');
    expect(warning?.count).toBe(1);
    // Spreadsheet numbering: the header is row 1, so the second gift is row 3.
    expect(warning?.exampleRows).toEqual([3]);
    expect(warning?.message).toContain('overwrite');
  });

  it('does not warn about two identical gifts with no Gift ID, which are two real gifts', () => {
    const rows = [
      { 'Donor Name': 'Ada', 'Primary Email': 'ada@example.org', Amount: '50', Date: '2024-01-05' },
      { 'Donor Name': 'Ada', 'Primary Email': 'ada@example.org', Amount: '50', Date: '2024-01-05' },
    ];
    const { plan, record } = reconcile(rows);

    expect(plan.payloads[0].external_id).not.toBe(plan.payloads[1].external_id);
    expect(record.warnings.find((w) => w.kind === 'duplicate_gift_id')).toBeUndefined();
    expect(record.canonical_totals.donors).toBe(1);
    expect(record.canonical_totals.gifts).toBe(2);
  });

  it('holds back a gift with no donor instead of importing it as Anonymous', () => {
    const rows = [
      { Amount: '100', Date: '2024-01-05' },
      { Amount: '250', Date: '2024-02-05' },
    ];
    const { record } = reconcile(rows);
    const warning = record.warnings.find((w) => w.kind === 'no_donor');
    expect(warning?.count).toBe(2);
    expect(warning?.message).toContain('no name, email or donor ID');
    expect(record.reconciliation.rows_to_write).toBe(0);
  });

  it('names the columns whose data is being left behind', () => {
    const rows = [
      { Amount: '100', Date: '2024-01-05', 'Board Liaison': 'RB' },
      { Amount: '250', Date: '2024-02-05', 'Board Liaison': 'KT' },
    ];
    const { record } = reconcile(rows);
    const warning = record.warnings.find((w) => w.kind === 'unmapped_column');

    expect(warning?.message).toContain('Board Liaison');
    expect(record.drift_signals.unmapped_columns).toBe(1);
  });

  it('records every source column, mapped or not, for the sync run', () => {
    const rows = [
      { Amount: '100', Date: '2024-01-05', 'Board Liaison': 'RB' },
      { Amount: '250', Date: '2024-02-05', 'Board Liaison': 'KT' },
    ];
    const { record } = reconcile(rows);

    expect(record.source_fields.map((f) => f.header).sort()).toEqual([
      'Amount',
      'Board Liaison',
      'Date',
    ]);
    expect(record.source_fields.find((f) => f.header === 'Board Liaison')?.mapped_to).toBeNull();
    expect(record.source_fields.find((f) => f.header === 'Amount')?.mapped_to).toBe('amount');
    expect(record.source_totals).toMatchObject({ rows: 2, columns: 3, columns_mapped: 2 });
  });

  it('carries the mapping version so a later re-import can be compared to this one', () => {
    const { record } = reconcile(CLEAN_ROWS);
    expect(record.mapping_version).toBe('csv-donor-v2');
  });
});
