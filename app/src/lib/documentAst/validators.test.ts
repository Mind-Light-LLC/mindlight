import { describe, expect, it } from 'vitest';
import type { AccountingTableBlock, CanonicalDocument, SectionHeadingBlock } from './types';
import { validateCanonicalDocument } from './validators';

function makeValidDoc(): CanonicalDocument {
  return {
    schemaVersion: 1,
    archetype: 'full_grant_proposal',
    issuer: { displayName: 'Narika' },
    recipient: { organizationName: 'East Bay Community Foundation' },
    meta: {
      title: 'Survivor Advocacy Grant Proposal',
      subtitle: 'FY2026 Application',
      preparedDate: '2026-10-20',
      periodLabel: 'FY2026',
      zeroFingerprint: true,
      includeVerificationSeal: false,
      draftWatermark: false,
    },
    blocks: [
      { kind: 'cover', title: 'Survivor Advocacy Grant Proposal', preparedDate: '2026-10-20' },
      { kind: 'section_heading', level: 2, title: 'Overview', keepWithNext: true },
      {
        kind: 'paragraph',
        runs: [{ text: 'Grounded program narrative.' }],
        align: 'left',
        indentLevel: 0,
      },
    ],
    attachments: [],
    workspaceDiagnostics: { blockedLabels: [], unrecordedFields: [], warnings: [] },
  };
}

describe('validators (validateCanonicalDocument)', () => {
  it('accepts a valid zero-fingerprint CanonicalDocument', () => {
    expect(validateCanonicalDocument(makeValidDoc())).toEqual({ ok: true, issues: [] });
  });

  it('reports top-level schema, issuer, meta, seal conflict, and heading keepWithNext issues', () => {
    const base = makeValidDoc();
    const invalidHeading = {
      kind: 'section_heading',
      level: 2,
      title: 'Broken Heading',
      keepWithNext: false,
    } as unknown as SectionHeadingBlock;

    const broken: CanonicalDocument = {
      ...base,
      schemaVersion: 2 as unknown as 1,
      issuer: { displayName: '   ' },
      meta: {
        ...base.meta,
        title: '',
        preparedDate: '  ',
        zeroFingerprint: true,
        includeVerificationSeal: true,
      },
      blocks: [invalidHeading],
    };

    const result = validateCanonicalDocument(broken);
    expect(result.ok).toBe(false);
    expect(result.issues.map((i) => i.code)).toEqual([
      'INVALID_SCHEMA_VERSION',
      'EMPTY_ISSUER_NAME',
      'EMPTY_DOCUMENT_TITLE',
      'EMPTY_PREPARED_DATE',
      'ZERO_FINGERPRINT_SEAL_CONFLICT',
      'HEADING_KEEP_WITH_NEXT_REQUIRED',
    ]);
  });

  it('validates AccountingTableBlock column, ratio, header repeat, equal-width, and cell arity invariants', () => {
    const base = makeValidDoc();
    const colA = {
      key: 'a',
      label: 'Item',
      align: 'left' as const,
      format: 'text' as const,
      cpaFirstAndTotalCurrencySymbol: false,
    };
    const colB = {
      key: 'b',
      label: 'Amount',
      align: 'right' as const,
      format: 'currency_cents' as const,
      cpaFirstAndTotalCurrencySymbol: true,
    };

    const emptyColsTable: AccountingTableBlock = {
      kind: 'accounting_table',
      columnWidthRatios: [],
      columns: [],
      rows: [],
      repeatHeaderOnPageBreak: true,
    };

    const arityAndHeaderTable = {
      kind: 'accounting_table',
      columnWidthRatios: [1],
      columns: [colA, colB],
      rows: [{ kind: 'data', cells: ['Only one cell'] }],
      repeatHeaderOnPageBreak: false,
    } as unknown as AccountingTableBlock;

    const nonPositiveAndBadSumTable: AccountingTableBlock = {
      kind: 'accounting_table',
      columnWidthRatios: [0, 0.4],
      columns: [colA, colB],
      rows: [],
      repeatHeaderOnPageBreak: true,
    };

    const forcedEqualWidthTable: AccountingTableBlock = {
      kind: 'accounting_table',
      columnWidthRatios: [0.5, 0.5],
      columns: [colA, colB],
      rows: [{ kind: 'data', cells: ['Staff', 10_000] }],
      repeatHeaderOnPageBreak: true,
    };

    const singleColValidTable: AccountingTableBlock = {
      kind: 'accounting_table',
      columnWidthRatios: [1],
      columns: [colA],
      rows: [{ kind: 'data', cells: ['Single column schedule'] }],
      repeatHeaderOnPageBreak: true,
    };

    const result = validateCanonicalDocument({
      ...base,
      blocks: [
        emptyColsTable,
        arityAndHeaderTable,
        nonPositiveAndBadSumTable,
        forcedEqualWidthTable,
        singleColValidTable,
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.issues.map((i) => i.code)).toEqual([
      'TABLE_EMPTY_COLUMNS',
      'TABLE_REPEAT_HEADER_REQUIRED',
      'TABLE_RATIO_ARITY_MISMATCH',
      'TABLE_ROW_CELL_ARITY_MISMATCH',
      'TABLE_RATIO_NON_POSITIVE',
      'TABLE_RATIO_INVALID_SUM',
      'TABLE_FORCED_EQUAL_WIDTH',
    ]);
  });

  it('detects diagnostic software banner bleed across blocks when zeroFingerprint is true, and permits when false', () => {
    const base = makeValidDoc();
    const blocksWithBleed: CanonicalDocument['blocks'] = [
      {
        kind: 'letter_salutation',
        dateLine: '2026-10-20',
        recipientLines: ['Funder'],
        salutation: 'Verified by Mind Light',
      },
      {
        kind: 'key_value_grid',
        items: [{ label: 'Provenance', value: '[Generated by AI]' }],
      },
      {
        kind: 'signature_certification',
        certificationText: 'Written by your team; nothing here is generated.',
        signers: [{ name: 'A. Lee', title: 'Director' }],
      },
      {
        kind: 'footnote_list',
        items: [{ id: 'f1', text: 'This report has figures it cannot support' }],
      },
    ];

    const bledResult = validateCanonicalDocument({ ...base, blocks: blocksWithBleed });
    expect(bledResult.ok).toBe(false);
    expect(bledResult.issues).toHaveLength(4);
    expect(bledResult.issues.every((i) => i.code === 'ZERO_FINGERPRINT_DIAGNOSTIC_BLEED')).toBe(
      true,
    );

    const internalModeResult = validateCanonicalDocument({
      ...base,
      meta: { ...base.meta, zeroFingerprint: false, includeVerificationSeal: true },
      blocks: blocksWithBleed,
    });
    expect(internalModeResult).toEqual({ ok: true, issues: [] });
  });
});
