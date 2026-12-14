import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@lib/export/pdfHelpers', () => {
  const mockDoc = {
    internal: {
      pageSize: { getWidth: () => 210, getHeight: () => 297 },
      getNumberOfPages: () => 1,
    },
    output: vi.fn(() => new ArrayBuffer(8)),
    save: vi.fn(),
  };
  return {
    createDoc: vi.fn(() => mockDoc),
    addPageHeader: vi.fn(() => 30),
    addFooter: vi.fn(),
    checkPageBreak: vi.fn((_doc: unknown, y: number) => y),
    sectionHeader: vi.fn((_doc: unknown, y: number) => y + 8),
    writeBlock: vi.fn((_doc: unknown, _text: string, y: number) => y + 5),
    triggerDownload: vi.fn(),
  };
});

import {
  addPageHeader,
  createDoc,
  sectionHeader,
  triggerDownload,
  writeBlock,
} from '@lib/export/pdfHelpers';
import { buildBokPdf, bokPdfFilename, downloadBokPdf } from './bokPdf';
import type { BokSection } from '../bokSections';

const sections: BokSection[] = [
  {
    id: 'identity',
    heading: 'Who we are',
    blurb: 'Basics.',
    facts: [{ label: 'Mission', value: 'Verified light.', source: 'mission_ledger' }],
  },
  { id: 'programs', heading: 'Programs', blurb: 'Programs.', facts: [] },
  {
    id: 'funding',
    heading: 'Funders & money',
    blurb: 'Money.',
    facts: [
      { label: 'Donations received', value: '3 gifts totaling $750', source: 'funding' },
      { value: 'Phil noted a grant cycle.', source: 'memory', provenance: 'inferred' },
    ],
  },
];

const input = {
  orgName: 'Mind Light Films',
  aboutContent: 'About text.',
  sections,
  generatedAt: '2026-07-05',
};

describe('buildBokPdf', () => {
  beforeEach(() => vi.clearAllMocks());

  it('builds the document over the section model, skipping empty sections', () => {
    const doc = buildBokPdf(input);
    expect(createDoc).toHaveBeenCalledWith('p');
    expect(addPageHeader).toHaveBeenCalledWith(
      doc,
      'Mind Light Films: Organizational Knowledge',
      'Generated 2026-07-05 via mindlight.studio',
      210,
    );
    const sectionTitles = vi.mocked(sectionHeader).mock.calls.map((call) => call[2]);
    expect(sectionTitles).toEqual(['About', 'Who we are', 'Funders & money']);
    const blocks = vi.mocked(writeBlock).mock.calls.map((call) => call[1]);
    expect(blocks).toContain('- Mission: Verified light.');
    expect(blocks).toContain('- Phil noted a grant cycle. (Phil inferred this)');
  });

  it('downloads with the pdf mime type', () => {
    downloadBokPdf(input);
    expect(triggerDownload).toHaveBeenCalledWith(
      expect.any(ArrayBuffer),
      'mind-light-films-body-of-knowledge.pdf',
      'application/pdf',
    );
  });

  it('builds a safe filename', () => {
    expect(bokPdfFilename(null)).toBe('organization-body-of-knowledge.pdf');
  });
});
