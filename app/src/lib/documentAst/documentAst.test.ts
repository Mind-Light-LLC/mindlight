import { describe, expect, it } from 'vitest';
import { letterheadFrom } from '@lib/export/reportStandards';
import { buildFunderReport } from '@lib/export/funderReport/model';
import {
  ACCOUNTING_NOT_RECORDED,
  buildAccountingTableFromGrid,
  compileFunderReportToAst,
  compileGrantApplicationToAst,
  compilePacketToAst,
  deriveColumnWidthRatios,
  formatAccountingCurrencyCents,
  formatAccountingTableRows,
  validateCanonicalDocument,
  type AccountingTableBlock,
} from './index';

describe('formatAccountingCurrencyCents (CPA schedule currency rules)', () => {
  it('prints Not recorded for null, undefined, and NaN, never $0', () => {
    expect(formatAccountingCurrencyCents(null, { cpaFirstAndTotalCurrencySymbol: true })).toBe(
      ACCOUNTING_NOT_RECORDED,
    );
    expect(formatAccountingCurrencyCents(undefined)).toBe('Not recorded');
    expect(formatAccountingCurrencyCents(Number.NaN)).toBe('Not recorded');
  });

  it('prints genuine zero as $0 or 0 rather than Not recorded', () => {
    expect(
      formatAccountingCurrencyCents(0, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: true,
      }),
    ).toBe('$0');
    expect(
      formatAccountingCurrencyCents(0, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: false,
        rowKind: 'data',
      }),
    ).toBe('0');
  });

  it('prints $ only on the first numeric data row and double-ruled total rows when cpaFirstAndTotalCurrencySymbol is true', () => {
    expect(
      formatAccountingCurrencyCents(4_000_000, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: true,
        rowKind: 'data',
      }),
    ).toBe('$40,000');

    expect(
      formatAccountingCurrencyCents(1_000_000, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: false,
        rowKind: 'data',
      }),
    ).toBe('10,000');

    expect(
      formatAccountingCurrencyCents(5_000_000, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: false,
        rowKind: 'subtotal',
        ruleBelow: 'single',
      }),
    ).toBe('50,000');

    expect(
      formatAccountingCurrencyCents(5_000_000, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: false,
        rowKind: 'total',
        ruleBelow: 'double',
      }),
    ).toBe('$50,000');
  });

  it('prints $ on every numeric row when cpaFirstAndTotalCurrencySymbol is false', () => {
    expect(
      formatAccountingCurrencyCents(1_250_50, {
        cpaFirstAndTotalCurrencySymbol: false,
        isFirstNumericDataRow: false,
        rowKind: 'data',
      }),
    ).toBe('$1,250.50');
  });

  it('tracks first numeric data row after a leading Not recorded row in formatAccountingTableRows', () => {
    const block: AccountingTableBlock = {
      kind: 'accounting_table',
      columnWidthRatios: [0.68, 0.32],
      columns: [
        {
          key: 'line',
          label: 'Line Item',
          align: 'left',
          format: 'text',
          cpaFirstAndTotalCurrencySymbol: false,
        },
        {
          key: 'amount',
          label: 'Amount',
          align: 'right',
          format: 'currency_cents',
          cpaFirstAndTotalCurrencySymbol: true,
        },
      ],
      rows: [
        { kind: 'data', cells: ['Prior period carryover', null] },
        { kind: 'data', cells: ['Personnel', 4_000_000] },
        { kind: 'data', cells: ['Program supplies', 1_000_000] },
        { kind: 'subtotal', cells: ['Subtotal direct', 5_000_000], ruleBelow: 'single' },
        {
          kind: 'total',
          cells: ['Total project budget', 5_000_000],
          ruleAbove: 'single',
          ruleBelow: 'double',
        },
      ],
      repeatHeaderOnPageBreak: true,
    };

    const formatted = formatAccountingTableRows(block);
    expect(formatted.map((r) => r[1])).toEqual([
      'Not recorded',
      '$40,000',
      '10,000',
      '50,000',
      '$50,000',
    ]);
  });
});

describe('deriveColumnWidthRatios & validateCanonicalDocument', () => {
  it('derives unequal column width ratios summing to 1.0', () => {
    const ratios = deriveColumnWidthRatios([
      { format: 'text' },
      { format: 'currency_cents' },
      { format: 'percent' },
    ]);
    expect(ratios).toHaveLength(3);
    expect(ratios.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 6);
    expect(ratios[0]).toBeGreaterThan(ratios[1]);
    expect(ratios[1]).toBeGreaterThan(ratios[2]);
  });

  it('rejects forced equal-width multi-column tables and zeroFingerprint diagnostic bleed', () => {
    const doc = compileGrantApplicationToAst({
      title: 'Community Health Grant',
      questionAnswers: { need: 'Documented community health need.' },
      preparedDate: '2026-10-01',
    });
    expect(validateCanonicalDocument(doc).ok).toBe(true);

    const invalidEqualTable: AccountingTableBlock = {
      kind: 'accounting_table',
      columnWidthRatios: [0.5, 0.5],
      columns: [
        {
          key: 'a',
          label: 'Item',
          align: 'left',
          format: 'text',
          cpaFirstAndTotalCurrencySymbol: false,
        },
        {
          key: 'b',
          label: 'Cost',
          align: 'right',
          format: 'currency_cents',
          cpaFirstAndTotalCurrencySymbol: true,
        },
      ],
      rows: [{ kind: 'data', cells: ['Staff', 100_00] }],
      repeatHeaderOnPageBreak: true,
    };

    const broken = {
      ...doc,
      meta: { ...doc.meta, zeroFingerprint: true, includeVerificationSeal: true },
      blocks: [
        ...doc.blocks,
        invalidEqualTable,
        {
          kind: 'paragraph' as const,
          runs: [{ text: 'This report has figures it cannot support' }],
          align: 'left' as const,
          indentLevel: 0,
        },
      ],
    };

    const res = validateCanonicalDocument(broken);
    expect(res.ok).toBe(false);
    expect(res.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining([
        'ZERO_FINGERPRINT_SEAL_CONFLICT',
        'TABLE_FORCED_EQUAL_WIDTH',
        'ZERO_FINGERPRINT_DIAGNOSTIC_BLEED',
      ]),
    );
  });
});

describe('CanonicalDocument AST compilers', () => {
  it('compiles Answer Studio ExportInput and GrantWriterModal proposal into valid CanonicalDocument v1', () => {
    const answersAst = compileGrantApplicationToAst({
      title: 'Irvine Foundation Letter of Inquiry',
      questionAnswers: {
        need: { content: 'Bay Area families need shelter.', word_count: 5 },
      },
      nofoParsedQuestions: [
        { id: 'need', text: 'Statement of need', section: 'Program Overview' },
        { id: 'budget', text: 'Budget narrative', critical: true },
      ],
      documentChecklist: [
        { document_name: 'IRS 501(c)(3) letter', status: 'pending', required: true },
      ],
      preparedDate: '2026-10-10',
    });

    expect(answersAst.schemaVersion).toBe(1);
    expect(answersAst.archetype).toBe('formal_letter_loi');
    expect(answersAst.workspaceDiagnostics.blockedLabels).toEqual([
      'Budget narrative',
      'IRS 501(c)(3) letter',
    ]);
    expect(validateCanonicalDocument(answersAst).ok).toBe(true);

    const gridTable = buildAccountingTableFromGrid({
      columns: [
        { key: 'item', label: 'Category', type: 'text' },
        { key: 'cost', label: 'Requested', type: 'currency', totals: true },
      ],
      rows: [
        { item: { raw: 'Caseworkers' }, cost: { raw: '40000' } },
        { item: { raw: 'Emergency stipends' }, cost: { raw: '15000' } },
      ],
    });
    expect(gridTable).not.toBeNull();
    expect(gridTable?.rows).toHaveLength(3);
    expect(gridTable?.rows[2]).toMatchObject({
      kind: 'total',
      ruleAbove: 'single',
      ruleBelow: 'double',
    });
  });

  it('compiles FunderReportModel keeping blockedLabels on workspaceDiagnostics and zero red banners in blocks', () => {
    const model = buildFunderReport({
      organizationName: 'Narika',
      funderName: 'Blue Shield Foundation',
      grantTitle: 'Survivor Advocacy Fund',
      amountAwarded: 150_000,
      periodStart: '2026-01-01',
      periodEnd: '2026-06-30',
      programs: [{ id: 'p1', name: 'Advocacy' }],
      allocations: [{ id: 'a1', program_id: 'p1', allocated_amount: 150_000, status: 'approved' }],
      outcomes: [],
      spend: [],
      spendReadStatus: 'unverified',
      allocationReadStatus: 'complete',
      spendBasis: 'project-to-date',
      asOf: '2026-07-15',
    });
    const lh = letterheadFrom({ name: 'Narika', ein: '94-3178820' });
    const ast = compileFunderReportToAst(model, lh, { zeroFingerprint: true });

    expect(ast.archetype).toBe('funder_progress_report');
    expect(ast.workspaceDiagnostics.blockedLabels).toContain('Spent in reporting period');
    expect(validateCanonicalDocument(ast).ok).toBe(true);
  });

  it('compiles PacketPreviewSection[] into a valid board_packet CanonicalDocument', () => {
    const lh = letterheadFrom({
      name: 'Oak Street Community Services',
      ein: '94-1112233',
      report_standards: { signer: { name: 'M. Chen', title: 'Board Treasurer' } },
    });
    const ast = compilePacketToAst(
      [
        {
          id: 'cash',
          heading: 'Cash Position',
          rows: [
            { label: 'Operating checking', value: '$142,500' },
            { label: 'Restricted reserve', value: null },
          ],
        },
      ],
      lh,
      {
        title: 'Q3 Board Financial Packet',
        preparedDate: '2026-10-15',
        blockedLabels: ['Restricted reserve'],
        zeroFingerprint: true,
      },
    );

    expect(ast.archetype).toBe('board_packet');
    expect(ast.workspaceDiagnostics.blockedLabels).toEqual(['Restricted reserve']);
    expect(ast.workspaceDiagnostics.unrecordedFields).toContain(
      'Cash Position: Restricted reserve',
    );
    expect(validateCanonicalDocument(ast).ok).toBe(true);
  });
});
