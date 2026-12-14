import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validateCanonicalDocument } from '@lib/documentAst';

const mockDoc = {
  internal: { pageSize: { getWidth: () => 215.9, getHeight: () => 279.4 } },
  setFontSize: vi.fn(),
  setTextColor: vi.fn(),
  setFillColor: vi.fn(),
  setFont: vi.fn(),
  text: vi.fn(),
  rect: vi.fn(),
  splitTextToSize: vi.fn((text: unknown) => [String(text)]),
  save: vi.fn(),
  addPage: vi.fn(),
};

vi.mock('./pdfHelpers', () => ({
  GOLD: [212, 175, 55],
  DARK: [26, 26, 26],
  GRAY: [150, 150, 150],
  RED: [220, 53, 69],
  MARGIN: 20,
  fmtDate: vi.fn((d: unknown) => String(d ?? 'N/A')),
  createDoc: vi.fn(() => mockDoc),
  addIssuerLetterhead: vi.fn(() => 44),
  addVerificationSealFooter: vi.fn(() => 'a'.repeat(64)),
  addLine: vi.fn(),
  checkPageBreak: vi.fn((_doc: unknown, y: number) => y),
  writeBlock: vi.fn((_doc: unknown, _text: unknown, y: number) => y + 10),
  sectionHeader: vi.fn((_doc: unknown, y: number) => y + 10),
  tableHeader: vi.fn((_doc: unknown, y: number) => y + 7),
  sha256HexSync: vi.fn((payload: string) => `hash_${payload.length}`.padEnd(64, '0')),
}));

vi.mock('./pdfBranding', () => ({ loadNonprofitLogo: vi.fn(async () => null) }));
vi.mock('../usageTracker', () => ({ trackPdfExport: vi.fn() }));

import {
  compileFunderReportCanonicalDocument,
  generateFunderReportPDF,
  downloadFunderReport,
  type GenerateFunderReportParams,
} from './funderReportPDF';
import {
  RED,
  createDoc,
  addIssuerLetterhead,
  addVerificationSealFooter,
  sectionHeader,
  writeBlock,
} from './pdfHelpers';

/** Section titles go through the mocked sectionHeader, never through doc.text. */
function sections(): string[] {
  return vi.mocked(sectionHeader).mock.calls.map((call) => String(call[2]));
}

/** Paragraph copy goes through the mocked writeBlock. */
function blocks(): string[] {
  return vi.mocked(writeBlock).mock.calls.map((call) => String(call[1]));
}

/** Every string the renderer wrote, so assertions read like the printed page. */
function written(): string[] {
  return mockDoc.text.mock.calls.map((call) => String(call[0]));
}

function params(overrides: Partial<GenerateFunderReportParams> = {}): GenerateFunderReportParams {
  return {
    spendReadStatus: 'complete',
    allocationReadStatus: 'complete',
    spendBasis: 'project-to-date',
    organizationName: 'Clean Water Initiative',
    funderName: 'Example Foundation',
    grantTitle: 'Rural Water Access Program',
    amountAwarded: 250_000,
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
    programs: [{ id: 'prog-1', name: 'Rural Water Access' }],
    allocations: [
      { id: 'a1', program_id: 'prog-1', allocated_amount: 250_000, status: 'approved' },
    ],
    outcomes: [
      {
        id: 'o1',
        program_id: 'prog-1',
        metric_name: 'People reached',
        metric_target: 5000,
        metric_achieved: 4278,
        metric_unit: 'residents',
        source_attribution: 'field_proposal:p1',
      },
    ],
    spend: [{ program_id: 'prog-1', amount: 174_200 }],
    asOf: '2026-09-02',
    ...overrides,
  };
}

describe('generateFunderReportPDF', () => {
  beforeEach(() => {
    Object.values(mockDoc).forEach((v) => {
      if (typeof v === 'function' && 'mockClear' in v) (v as { mockClear: () => void }).mockClear();
    });
    vi.mocked(createDoc).mockClear();
    vi.mocked(addIssuerLetterhead).mockClear();
    vi.mocked(addVerificationSealFooter).mockClear();
    vi.mocked(sectionHeader).mockClear();
    vi.mocked(writeBlock).mockClear();
  });

  it('derives issuer letterhead via letterheadFrom and defaults to US letter', () => {
    generateFunderReportPDF(
      params({
        nonprofit: {
          name: 'Clean Water Initiative',
          ein: '94-7654321',
          report_standards: { legalName: 'Clean Water Initiative, Inc.' },
        },
      }),
    );
    expect(createDoc).toHaveBeenCalledWith('p', 'letter');
    expect(addIssuerLetterhead).toHaveBeenCalledWith(
      mockDoc,
      expect.objectContaining({
        title: 'Grant Report',
        letterhead: expect.objectContaining({
          displayName: 'Clean Water Initiative, Inc.',
          ein: '94-7654321',
        }),
      }),
    );
  });

  it('respects a4 pageSize from report_standards when configured', () => {
    generateFunderReportPDF(
      params({
        nonprofit: {
          name: 'Clean Water Initiative',
          report_standards: { pageSize: 'a4' },
        },
      }),
    );
    expect(createDoc).toHaveBeenCalledWith('p', 'a4');
  });

  it('stamps the Mind Light SHA-256 provenance verification footer', () => {
    generateFunderReportPDF(params({ attested: true }));
    expect(addVerificationSealFooter).toHaveBeenCalledWith(
      mockDoc,
      expect.objectContaining({
        orgName: 'Clean Water Initiative',
        attested: true,
        sha256: expect.any(String),
      }),
    );
  });

  it('prints the funding figures', () => {
    generateFunderReportPDF(params());
    const out = written();
    expect(out).toContain('$250,000');
    expect(out).toContain('$174,200');
    expect(out).toContain('$75,800');
  });

  it('names the funder and the period', () => {
    generateFunderReportPDF(params());
    const out = written().join(' | ');
    expect(out).toContain('Prepared for Example Foundation');
    expect(out).toContain('2026-01-01 to 2026-12-31');
  });

  it('prints Not recorded instead of a zero it cannot support', () => {
    generateFunderReportPDF(params({ spend: [], spendReadStatus: 'unverified' }));
    const out = written();
    expect(out).toContain('Not recorded');
    expect(out).not.toContain('$0');
  });

  it('leads with a notice naming every unsupported figure', () => {
    generateFunderReportPDF(params({ spend: [], spendReadStatus: 'unverified' }));
    const out = written().join(' | ');
    expect(out).toContain('This report has figures it cannot support');
    expect(out).toContain('Not recorded: Spent in reporting period');
    expect(out).toContain('Not recorded: Remaining');
  });

  it('draws no notice when every figure is supported', () => {
    generateFunderReportPDF(params());
    expect(written().join(' | ')).not.toContain('cannot support');
  });

  it('prints a genuine zero as a number, since zero is a claim', () => {
    generateFunderReportPDF(params({ spend: [{ program_id: 'prog-1', amount: 0 }] }));
    const out = written();
    expect(out).toContain('$0');
  });

  it('says an outcome came from the field rather than printing a raw source id', () => {
    generateFunderReportPDF(params());
    const out = written().join(' | ');
    expect(out).toContain('Reported from the field and confirmed by a member of the team.');
    expect(out).not.toContain('field_proposal:p1');
  });

  it('prints the raw attribution for an outcome entered by hand', () => {
    generateFunderReportPDF(
      params({
        outcomes: [
          {
            id: 'o1',
            program_id: 'prog-1',
            metric_name: 'People reached',
            metric_target: 5000,
            metric_achieved: 4278,
            metric_unit: null,
            source_attribution: 'admin_entry',
          },
        ],
      }),
    );
    expect(written().join(' | ')).toContain('Source: admin_entry.');
  });

  it('says nothing was entered rather than implying nothing happened', () => {
    generateFunderReportPDF(params({ outcomes: [] }));
    const copy = blocks().join(' | ');
    expect(copy).toContain('not a claim that nothing happened');
  });

  it('never invents narrative, and says who writes it', () => {
    generateFunderReportPDF(params());
    expect(blocks().some((t) => t.includes('written by your team'))).toBe(true);
  });

  it('carries human narrative through instead of the placeholder', () => {
    generateFunderReportPDF(params({ narrative: { activities: 'Two installations remain.' } }));
    const copy = blocks().join(' | ');
    expect(copy).toContain('Two installations remain.');
  });

  it('publishes a provenance appendix so the figures can be checked', () => {
    generateFunderReportPDF(params());
    expect(sections()).toContain('HOW THESE FIGURES WERE WORKED OUT');
    expect(blocks().some((t) => t.includes('approved allocations'))).toBe(true);
  });

  it('prints the source row count, since zero rows is the informative case', () => {
    generateFunderReportPDF(params({ allocations: [] }));
    expect(written().join(' | ')).toContain('(0 records)');
  });

  it('emits zero red error boxes and zero Mind Light seal metadata when zeroFingerprint is true', () => {
    const input = params({
      spend: [],
      spendReadStatus: 'unverified',
      zeroFingerprint: true,
    });
    generateFunderReportPDF(input);

    const allText = [...written(), ...blocks()].join(' | ');
    expect(allText).toContain('Not recorded');
    expect(allText).not.toContain('$0');
    expect(allText).not.toContain('This report has figures it cannot support');
    expect(allText).not.toContain('Mind Light');
    expect(allText).not.toContain('SHA-256');
    expect(allText).not.toContain('written by your team');
    expect(addVerificationSealFooter).not.toHaveBeenCalled();
    expect(mockDoc.setFillColor).not.toHaveBeenCalledWith(253, 246, 246);
    expect(mockDoc.setTextColor).not.toHaveBeenCalledWith(...RED);

    const ast = compileFunderReportCanonicalDocument(input);
    expect(validateCanonicalDocument(ast).ok).toBe(true);
    expect(ast.workspaceDiagnostics.blockedLabels).toContain('Spent in reporting period');
  });
});

describe('downloadFunderReport', () => {
  beforeEach(() => {
    mockDoc.save.mockClear();
  });

  it('saves with a filename naming the org and the funder', async () => {
    await downloadFunderReport({ ...params(), nonprofit: { id: 'np-1', name: 'CWI' } });
    expect(mockDoc.save).toHaveBeenCalledWith(
      'Clean_Water_Initiative_Grant_Report_Example_Foundation.pdf',
    );
  });
});
