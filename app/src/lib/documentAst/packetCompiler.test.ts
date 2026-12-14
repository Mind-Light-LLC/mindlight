import { describe, expect, it } from 'vitest';
import { letterheadFrom } from '@lib/export/reportStandards';
import { compilePacketToAst } from './packetCompiler';
import { validateCanonicalDocument } from './validators';

describe('packetCompiler', () => {
  it('compiles metadata, row tables, narrative body, empty notes, and letterhead signers', () => {
    const letterhead = letterheadFrom({
      name: 'Oak Street Community Services',
      ein: '94-1112233',
      report_standards: {
        signer: { name: 'M. Chen', title: 'Board Treasurer' },
      },
    });

    const doc = compilePacketToAst(
      [
        {
          id: 'liquidity',
          heading: 'Cash & Reserves',
          rows: [
            { label: 'Operating cash', value: '$185,000', note: 'Reconciled through Q3' },
            { label: 'Endowment draw', value: null },
          ],
        },
        {
          id: 'commentary',
          heading: 'Treasurer Commentary',
          body: 'Operating liquidity remains above the 90-day reserve target.\n\nNo line-of-credit draws occurred.',
        },
        {
          id: 'deferred',
          heading: 'Capital Projects',
          emptyNote: 'No capital expenditures scheduled this quarter.',
        },
      ],
      letterhead,
      {
        title: 'Q3 Board Finance Packet',
        subtitle: 'Prepared for the Finance Committee',
        preparedDate: '2026-10-15',
        periodLabel: 'Q3 FY2026',
        metadata: [
          { label: 'Committee', value: 'Finance & Audit' },
          { label: 'Basis', value: 'Accrual' },
        ],
        blockedLabels: ['Endowment draw'],
        zeroFingerprint: true,
        attested: true,
      },
    );

    expect(doc.archetype).toBe('board_packet');
    expect(doc.meta).toEqual({
      title: 'Q3 Board Finance Packet',
      subtitle: 'Prepared for the Finance Committee',
      preparedDate: '2026-10-15',
      periodLabel: 'Q3 FY2026',
      zeroFingerprint: true,
      includeVerificationSeal: false,
      draftWatermark: false,
    });
    expect(doc.blocks.some((b) => b.kind === 'key_value_grid')).toBe(true);
    expect(doc.blocks.some((b) => b.kind === 'accounting_table')).toBe(true);
    expect(doc.blocks.some((b) => b.kind === 'signature_certification')).toBe(true);
    expect(doc.workspaceDiagnostics).toEqual({
      blockedLabels: ['Endowment draw'],
      unrecordedFields: ['Cash & Reserves: Endowment draw'],
      warnings: ['Capital Projects: No capital expenditures scheduled this quarter.'],
    });
    expect(validateCanonicalDocument(doc).ok).toBe(true);
  });

  it('omits signature_certification when no signers exist and supports non-zeroFingerprint options', () => {
    const letterhead = letterheadFrom({ name: 'Narika' });
    const doc = compilePacketToAst(
      [{ id: 'summary', heading: 'Executive Summary', body: 'Quarterly snapshot.' }],
      letterhead,
      {
        archetype: 'financial_schedule',
        preparedDate: '2026-10-18',
        zeroFingerprint: false,
        includeVerificationSeal: true,
        draftWatermark: true,
      },
    );

    expect(doc.archetype).toBe('financial_schedule');
    expect(doc.meta.includeVerificationSeal).toBe(true);
    expect(doc.meta.draftWatermark).toBe(true);
    expect(doc.blocks.some((b) => b.kind === 'signature_certification')).toBe(false);
    expect(validateCanonicalDocument(doc).ok).toBe(true);
  });
});
