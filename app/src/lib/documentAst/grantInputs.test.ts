import { describe, expect, it } from 'vitest';
import {
  isAttachmentBlocking,
  normalizeAttachmentManifest,
  normalizeLooseGrantQuestions,
  paragraphsFromNarrative,
} from './grantInputs';

describe('grantInputs', () => {
  describe('normalizeLooseGrantQuestions', () => {
    it('merges string and object NOFO prompts with string and object answers and extra slug keys', () => {
      const rows = normalizeLooseGrantQuestions(
        {
          q_0: 'First answer text.',
          need_stmt: { content: 'Documented housing need.' },
          '42': '   ',
          q_3_sustainability_plan: 'Multi-year funder commitments.',
          'Custom Heading': { notContent: 123 },
        },
        [
          'Executive summary prompt',
          '   ',
          null,
          {
            id: 'need_stmt',
            question: 'Statement of need',
            section_name: 'Community Context',
            critical: true,
          },
          {
            id: 42,
            prompt: 'Evaluation metrics',
            nofo_section: 'Outcomes',
          },
          { id: 'ignored_without_text' },
        ],
      );

      expect(rows).toEqual([
        {
          id: 'q_0',
          heading: 'Executive summary prompt',
          section: null,
          content: 'First answer text.',
          answered: true,
          fromNofo: true,
          critical: false,
        },
        {
          id: 'need_stmt',
          heading: 'Statement of need',
          section: 'Community Context',
          content: 'Documented housing need.',
          answered: true,
          fromNofo: true,
          critical: true,
        },
        {
          id: '42',
          heading: 'Evaluation metrics',
          section: 'Outcomes',
          content: '   ',
          answered: false,
          fromNofo: true,
          critical: false,
        },
        {
          id: 'q_3_sustainability_plan',
          heading: 'Sustainability plan',
          section: null,
          content: 'Multi-year funder commitments.',
          answered: true,
          fromNofo: false,
          critical: false,
        },
        {
          id: 'Custom Heading',
          heading: 'Custom Heading',
          section: null,
          content: '',
          answered: false,
          fromNofo: false,
          critical: false,
        },
      ]);
    });

    it('handles non-object questionAnswers gracefully', () => {
      expect(normalizeLooseGrantQuestions(null, ['Prompt one'])).toHaveLength(1);
      expect(normalizeLooseGrantQuestions(['not-a-map'], undefined)).toEqual([]);
    });
  });

  describe('normalizeAttachmentManifest & isAttachmentBlocking', () => {
    it('normalizes string and object checklist entries and ignores invalid items', () => {
      expect(normalizeAttachmentManifest(null)).toEqual([]);

      const manifest = normalizeAttachmentManifest([
        'IRS 501(c)(3) determination letter',
        '   ',
        null,
        {
          id: 'audit_2025',
          document_name: 'FY2025 Audited Financials',
          status: 'uploaded',
          required: true,
          storage_path: 'org-1/audit.pdf',
          mime_type: 'application/pdf',
          sha256: 'abc123',
        },
        {
          name: 'Optional press kit',
          required: false,
        },
        { status: 'pending' },
      ]);

      expect(manifest).toEqual([
        {
          id: 'att_1',
          label: 'IRS 501(c)(3) determination letter',
          required: true,
          status: 'pending',
        },
        {
          id: 'audit_2025',
          label: 'FY2025 Audited Financials',
          required: true,
          status: 'uploaded',
          storagePath: 'org-1/audit.pdf',
          mimeType: 'application/pdf',
          sha256: 'abc123',
        },
        {
          id: 'att_5',
          label: 'Optional press kit',
          required: false,
          status: 'pending',
          storagePath: null,
          mimeType: null,
          sha256: null,
        },
      ]);

      expect(isAttachmentBlocking(manifest[0]!)).toBe(true);
      expect(isAttachmentBlocking(manifest[1]!)).toBe(false);
      expect(isAttachmentBlocking(manifest[2]!)).toBe(false);
      expect(
        isAttachmentBlocking({
          id: 'verified_doc',
          label: 'Board Roster',
          required: true,
          status: 'Verified',
        }),
      ).toBe(false);
    });
  });

  describe('paragraphsFromNarrative', () => {
    it('splits multi-paragraph prose on blank lines and trims chunks', () => {
      expect(paragraphsFromNarrative('   ')).toEqual([]);
      expect(
        paragraphsFromNarrative('First paragraph.\n\n  Second paragraph.  \n \nThird.'),
      ).toEqual([
        { kind: 'paragraph', runs: [{ text: 'First paragraph.' }], align: 'left', indentLevel: 0 },
        {
          kind: 'paragraph',
          runs: [{ text: 'Second paragraph.' }],
          align: 'left',
          indentLevel: 0,
        },
        { kind: 'paragraph', runs: [{ text: 'Third.' }], align: 'left', indentLevel: 0 },
      ]);
    });
  });
});
