// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { letterheadFrom } from '@lib/export/reportStandards';
import {
  buildGrantApplicationCanonicalDocument,
  issuerFromLetterhead,
  narrativeParagraphs,
} from './grantBuilder';

describe('grantBuilder', () => {
  it('maps letterhead to CanonicalDocxIssuer and splits multi-paragraph narrative text', () => {
    const letterhead = letterheadFrom({
      name: 'Riverbend Kitchen',
      ein: '94-1234567',
      theme_color: '#1e3a5f',
      report_standards: { legalName: '' },
    });
    const issuer = issuerFromLetterhead(letterhead);
    expect(issuer.displayName).toBe('Riverbend Kitchen');
    expect(issuer.legalName).toBeNull();
    expect(issuer.ein).toBe('94-1234567');
    expect(issuer.accentHex).toBe('#1e3a5f');

    const blocks = narrativeParagraphs('First paragraph.\n\n  Second paragraph. \n\n\n');
    expect(blocks).toEqual([
      {
        kind: 'paragraph',
        align: 'left',
        indentLevel: 0,
        runs: [{ text: 'First paragraph.' }],
      },
      {
        kind: 'paragraph',
        align: 'left',
        indentLevel: 0,
        runs: [{ text: 'Second paragraph.' }],
      },
    ]);
    expect(narrativeParagraphs('   \n\n  ')).toEqual([]);
  });

  it('handles blank grant applications with default title and empty-narrative placeholder', () => {
    const built = buildGrantApplicationCanonicalDocument({
      title: '   ',
      preparedDate: '2026-12-09',
    });

    expect(built.document.meta.title).toBe('Grant application');
    expect(built.document.meta.zeroFingerprint).toBe(true);
    expect(built.document.meta.includeVerificationSeal).toBe(false);
    expect(built.blockedLabels).toEqual([]);
    expect(built.previewSections).toEqual([
      {
        id: 'narrative-empty',
        heading: 'Application Narrative',
        emptyNote: 'No answers recorded yet.',
      },
    ]);
  });

  it('merges NOFO parsed questions, extra answers, and attachment readiness states', () => {
    const built = buildGrantApplicationCanonicalDocument({
      title: 'Community Resilience Application',
      organizationName: 'Harbor Aid',
      nonprofit: {
        ein: '94-7654321',
        report_standards: { legalName: 'Harbor Community Aid, Inc.' },
      },
      preparedDate: '2026-12-09',
      attested: true,
      zeroFingerprint: false,
      nofoParsedQuestions: [
        null,
        { id: 'q-need', question: 'Statement of Need', section: 'Part 1' },
        { text: 'Evaluation Plan' },
      ],
      questionAnswers: {
        'q-need': '  Serving 1,400 households weekly. ',
        'q-3': { content: 42 },
        'extra-budget': { content: '  Detailed budget narrative. ' },
      },
      documentChecklist: [
        'Board Roster',
        { document_name: 'IRS Determination Letter', required: true, status: 'verified' },
        { name: 'Optional Brochure', required: false, status: 'pending' },
        { name: '   ' },
        null,
      ],
    });

    expect(built.document.meta.draftWatermark).toBe(false);
    expect(built.document.meta.includeVerificationSeal).toBe(true);
    expect(built.document.attachments.map((a) => a.label)).toEqual([
      'Board Roster',
      'IRS Determination Letter',
      'Optional Brochure',
    ]);
    expect(built.blockedLabels).toEqual(['Evaluation Plan', 'Attachment: Board Roster']);
    expect(built.document.workspaceDiagnostics.unrecordedFields).toEqual(['Evaluation Plan']);
    expect(built.previewSections).toEqual([
      {
        id: 'q-need',
        heading: 'Statement of Need',
        body: 'Serving 1,400 households weekly.',
      },
      {
        id: 'q-3',
        heading: 'Evaluation Plan',
        emptyNote: 'Not recorded',
      },
      {
        id: 'extra-budget',
        heading: 'extra-budget',
        body: 'Detailed budget narrative.',
      },
    ]);
  });
});
