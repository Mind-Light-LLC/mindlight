import { describe, expect, it } from 'vitest';
import { compileGrantApplicationToAst } from './grantCompiler';
import { validateCanonicalDocument } from './validators';

describe('grantCompiler', () => {
  it('compiles GrantProposalAstInput for full proposals with tables, gaps, and attachments', () => {
    const doc = compileGrantApplicationToAst({
      meta: {
        funder_name: 'East Bay Community Foundation',
        amount_requested: '75000',
        deadline: '2026-11-15',
        title: 'Youth Stability Initiative',
      },
      nonprofit: {
        name: 'Oak Street Community Services',
        ein: '94-1112233',
        addressLine: '410 Oak St, Oakland, CA',
        phone: '510-555-0140',
        website: 'https://oakstreet.example.org',
        accentHex: '#1f4e79',
      },
      selectedTemplate: {
        id: 'standard_proposal',
        name: 'Standard Proposal',
        sections: [
          { id: 'overview', label: 'Program Overview' },
          { id: 'budget', label: 'Project Budget' },
          { id: 'empty_table', label: 'Unconfigured Schedule' },
          { id: 'missing_sec', label: 'Evaluation Plan' },
        ],
      },
      content: {
        overview: 'Paragraph one.\n\nParagraph two.',
        missing_sec: '   ',
      },
      dataTables: {
        budget: {
          columns: [
            { key: 'line', label: 'Item', type: 'text' },
            { key: 'cost', label: 'Amount', type: 'currency', totals: true },
          ],
          rows: [{ line: { raw: 'Case management' }, cost: { raw: '75000' } }],
        },
        empty_table: {
          columns: [],
          rows: [],
        },
      },
      attachments: [
        { name: 'Board Roster', status: 'pending', required: true },
        { name: 'IRS Determination Letter', status: 'uploaded', required: true },
      ],
      date: '2026-10-20',
    });

    expect(doc.archetype).toBe('full_grant_proposal');
    expect(doc.blocks[0]?.kind).toBe('cover');
    expect(doc.issuer.displayName).toBe('Oak Street Community Services');
    expect(doc.issuer.accentHex).toBe('#1f4e79');
    expect(doc.recipient).toEqual({ organizationName: 'East Bay Community Foundation' });
    expect(doc.workspaceDiagnostics.unrecordedFields).toEqual([
      'Unconfigured Schedule',
      'Evaluation Plan',
    ]);
    expect(doc.workspaceDiagnostics.blockedLabels).toEqual(['Evaluation Plan', 'Board Roster']);
    expect(doc.workspaceDiagnostics.warnings).toEqual([
      'Table section "Unconfigured Schedule" has no configured columns.',
    ]);
    expect(validateCanonicalDocument(doc).ok).toBe(true);
  });

  it('detects formal_letter_loi archetype and supports non-zeroFingerprint proposals', () => {
    const loi = compileGrantApplicationToAst({
      meta: {
        funder_name: 'Irvine Foundation',
        amount_requested: '0',
        deadline: '',
        title: 'Housing Access Letter of Inquiry',
      },
      nonprofit: { name: 'Narika' },
      selectedTemplate: {
        id: 'loi_v1',
        name: 'LOI Template',
        sections: [{ id: 'summary', label: 'Inquiry Summary' }],
      },
      content: { summary: 'Concise letter body.' },
      date: '2026-10-22',
      zeroFingerprint: false,
      draftWatermark: true,
    });

    expect(loi.archetype).toBe('formal_letter_loi');
    expect(loi.blocks[0]?.kind).toBe('letter_salutation');
    expect(loi.meta.zeroFingerprint).toBe(false);
    expect(loi.meta.includeVerificationSeal).toBe(true);
    expect(loi.meta.draftWatermark).toBe(true);
    expect(validateCanonicalDocument(loi).ok).toBe(true);
  });

  it('compiles GrantAnswersAstInput with section headers and reports empty-answer warning', () => {
    const emptyDoc = compileGrantApplicationToAst({
      title: 'Draft Grant',
      questionAnswers: {},
      nofoParsedQuestions: [{ id: 'q1', text: 'Need statement', critical: true }],
      preparedDate: '2026-10-25',
    });
    expect(emptyDoc.workspaceDiagnostics.warnings).toEqual([
      'No narrative answers have been recorded yet.',
    ]);
    expect(emptyDoc.workspaceDiagnostics.blockedLabels).toEqual(['Need statement']);
    expect(validateCanonicalDocument(emptyDoc).ok).toBe(true);

    const populated = compileGrantApplicationToAst({
      title: 'Community Resilience Proposal',
      issuerName: 'Narika',
      recipientName: 'Blue Shield of California Foundation',
      preparedDate: '2026-10-25',
      questionAnswers: {
        q1: 'First section narrative.',
        q2: 'Second question in same section.',
        extra_unanswered: '',
      },
      nofoParsedQuestions: [
        { id: 'q1', text: 'Need', section: 'Background' },
        { id: 'q2', text: 'Population', section: 'Background' },
      ],
    });

    const headings = populated.blocks.filter((b) => b.kind === 'section_heading');
    expect(headings.map((h) => ({ level: h.level, title: h.title }))).toEqual([
      { level: 1, title: 'Background' },
      { level: 2, title: 'Need' },
      { level: 2, title: 'Population' },
    ]);
    expect(populated.workspaceDiagnostics.unrecordedFields).toEqual(['Extra unanswered']);
    expect(populated.workspaceDiagnostics.blockedLabels).toEqual([]);
    expect(validateCanonicalDocument(populated).ok).toBe(true);
  });
});
