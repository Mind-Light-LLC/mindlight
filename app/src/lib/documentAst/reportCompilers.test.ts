import { describe, expect, it } from 'vitest';
import { buildFunderReport } from '@lib/export/funderReport/model';
import { letterheadFrom } from '@lib/export/reportStandards';
import {
  compileFunderReportToAst,
  issuerFromLetterhead,
  signersFromLetterhead,
} from './reportCompilers';
import { validateCanonicalDocument } from './validators';

describe('reportCompilers', () => {
  it('maps issuerFromLetterhead and signersFromLetterhead with default title fallback', () => {
    const letterhead = letterheadFrom({
      name: 'Narika',
      ein: '94-3178820',
      website_url: 'https://narika.org',
      theme_color: '#2b547e',
      report_standards: {
        legalName: 'Narika Inc.',
        preparer: { name: '  A. Patel  ', title: '' },
        reviewer: { name: '   ', title: 'Reviewer' },
        signer: { name: 'R. Sharma', title: 'Executive Director' },
      },
    });

    expect(issuerFromLetterhead(letterhead)).toMatchObject({
      displayName: 'Narika Inc.',
      legalName: 'Narika Inc.',
      ein: '94-3178820',
      website: 'https://narika.org',
      accentHex: '#2b547e',
    });

    expect(signersFromLetterhead(letterhead)).toEqual([
      { name: 'A. Patel', title: 'Authorized Representative' },
      { name: 'R. Sharma', title: 'Executive Director' },
    ]);
  });

  it('compiles FunderReportModel with outcomes, narrative sections, signers, and footnote provenance', () => {
    const model = buildFunderReport({
      organizationName: 'Narika',
      funderName: 'Blue Shield of California Foundation',
      grantTitle: 'Survivor Safety & Economic Empowerment',
      amountAwarded: 120_000,
      periodStart: '2026-01-01',
      periodEnd: '2026-06-30',
      programs: [{ id: 'p1', name: 'Advocacy' }],
      allocations: [{ id: 'a1', program_id: 'p1', allocated_amount: 120_000, status: 'approved' }],
      outcomes: [
        {
          id: 'o1',
          program_id: 'p1',
          metric_name: 'Safety plans completed',
          metric_target: 100,
          metric_achieved: 84,
          metric_unit: 'clients',
          source_attribution: 'Case intake registry',
        },
        {
          id: 'o2',
          program_id: 'p1',
          metric_name: 'Community workshops',
          metric_target: null,
          metric_achieved: 12,
          metric_unit: null,
          source_attribution: 'field_report:fr-9',
        },
      ],
      spend: [
        { program_id: 'p1', amount: 65_000, allocationId: 'a1', transactionDate: '2026-04-10' },
      ],
      spendReadStatus: 'complete',
      allocationReadStatus: 'complete',
      spendBasis: 'project-to-date',
      narrative: {
        activities: 'Delivered multilingual crisis counseling.\n\nHosted legal clinics.',
        challenges: 'Rising Bay Area rental costs extended housing placement timelines.',
      },
      asOf: '2026-07-15',
    });

    const letterhead = letterheadFrom({
      name: 'Narika',
      ein: '94-3178820',
      report_standards: {
        signer: { name: 'R. Sharma', title: 'Executive Director' },
      },
    });

    const doc = compileFunderReportToAst(model, letterhead, {
      zeroFingerprint: true,
      attested: true,
    });

    expect(doc.archetype).toBe('funder_progress_report');
    expect(doc.meta.includeVerificationSeal).toBe(false);
    expect(doc.workspaceDiagnostics.warnings).toEqual([]);
    expect(doc.workspaceDiagnostics.unrecordedFields).toEqual([]);

    const tables = doc.blocks.filter((b) => b.kind === 'accounting_table');
    expect(tables).toHaveLength(2);
    expect(tables[1]?.rows[0]?.cells[0]).toBe('Safety plans completed (clients)');
    expect(tables[1]?.rows[1]?.cells[0]).toBe('Community workshops');

    expect(doc.blocks.some((b) => b.kind === 'signature_certification')).toBe(true);
    expect(doc.blocks.some((b) => b.kind === 'footnote_list')).toBe(true);
    expect(validateCanonicalDocument(doc).ok).toBe(true);
  });

  it('records missing narratives and empty outcomes on workspaceDiagnostics and honors non-zeroFingerprint seal options', () => {
    const model = buildFunderReport({
      organizationName: 'Oak Street Community Services',
      funderName: 'County Health Fund',
      grantTitle: 'Neighborhood Wellness',
      amountAwarded: null,
      periodStart: '2026-01-01',
      periodEnd: '2026-03-31',
      programs: [],
      allocations: [],
      outcomes: [],
      spend: [],
      spendReadStatus: 'unverified',
      allocationReadStatus: 'complete',
      asOf: '2026-04-15',
    });
    const letterhead = letterheadFrom({ name: 'Oak Street Community Services' });

    const doc = compileFunderReportToAst(model, letterhead, {
      zeroFingerprint: false,
      includeVerificationSeal: true,
      attested: false,
    });

    expect(doc.meta.zeroFingerprint).toBe(false);
    expect(doc.meta.includeVerificationSeal).toBe(true);
    expect(doc.workspaceDiagnostics.unrecordedFields).toEqual(
      expect.arrayContaining(['Activities', 'Challenges']),
    );
    expect(doc.workspaceDiagnostics.warnings).toEqual([
      'No outcomes have been recorded against this grant yet.',
    ]);
    expect(validateCanonicalDocument(doc).ok).toBe(true);
  });
});
