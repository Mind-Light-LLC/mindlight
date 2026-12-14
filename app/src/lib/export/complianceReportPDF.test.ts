import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./pdfHelpers', () => {
  const mockDoc = {
    internal: {
      pageSize: { getWidth: () => 210, getHeight: () => 297 },
      getNumberOfPages: () => 1,
    },
    setFontSize: vi.fn(),
    setTextColor: vi.fn(),
    setFont: vi.fn(),
    setFillColor: vi.fn(),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    setPage: vi.fn(),
    text: vi.fn(),
    rect: vi.fn(),
    roundedRect: vi.fn(),
    line: vi.fn(),
    save: vi.fn(),
    addPage: vi.fn(),
    splitTextToSize: vi.fn((t) => [String(t ?? '')]),
  };
  return {
    GOLD: [212, 175, 55],
    DARK: [26, 26, 26],
    GRAY: [130, 130, 130],
    LIGHT_GRAY: [200, 200, 200],
    GREEN: [39, 174, 96],
    RED: [220, 53, 69],
    MARGIN: 20,
    fmt: vi.fn((n) => `$${Number(n || 0).toFixed(2)}`),
    createDoc: vi.fn(() => mockDoc),
    addPageHeader: vi.fn((_d, _t, _s, _p) => 45),
    addLine: vi.fn(),
    addFooter: vi.fn(),
    checkPageBreak: vi.fn((_d, y) => y),
    writeBlock: vi.fn((_d, _t, y) => y + 20),
    sectionHeader: vi.fn((_d, y) => y + 10),
    tableHeader: vi.fn((_d, y) => y + 7),
  };
});

vi.mock('../usageTracker', () => ({
  trackPdfExport: vi.fn(),
}));

import { generateComplianceReportPDF, downloadComplianceReport } from './complianceReportPDF';
import { createDoc, writeBlock, sectionHeader } from './pdfHelpers';
import { trackPdfExport } from '../usageTracker';

const getMockDoc = () => createDoc();

const NONPROFIT = { id: 'np-1', name: 'Test Nonprofit', ein: '12-3456789' };
const DATA_990 = {
  contributions: 25000,
  programRevenue: 5000,
  totalRevenue: 30000,
  totalExpenses: 18000,
  totalAssets: 42000,
  netAssets: 24000,
  estimatedLines: ['Functional expense allocations use a default 75/15/10 split.'],
};
const ANALYSIS = {
  partIIINarrative: 'We delivered mission services across Los Angeles.',
  recommendations: [
    { priority: 'medium', title: 'Review allocations', action: 'Validate by class.' },
  ],
  scheduleRequirements: ['Schedule A'],
};
const POSTURE = {
  obligations: [],
  counts: { met: 4, at_risk: 1, unmet: 2, unknown: 3, not_applicable: 0 },
  coverage: { judged: 7, total: 10, ratio: 0.7 },
  headlineSeverity: 'high' as const,
  evaluatedAt: '2026-09-07T00:00:00.000Z',
};

describe('complianceReportPDF', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns a document', () => {
    const doc = generateComplianceReportPDF({
      nonprofit: NONPROFIT,
      data990: DATA_990,
      analysis: ANALYSIS,
      posture: POSTURE,
    });
    expect(doc).toHaveProperty('save');
  });

  it('renders an advisory working-paper note', () => {
    generateComplianceReportPDF({
      nonprofit: NONPROFIT,
      data990: DATA_990,
      analysis: ANALYSIS,
      posture: POSTURE,
    });

    expect(writeBlock).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('Working paper only'),
      expect.any(Number),
      8,
      [120, 90, 18],
      4.5,
    );
  });

  it('adds an estimate notes section when derived values are present', () => {
    generateComplianceReportPDF({
      nonprofit: NONPROFIT,
      data990: DATA_990,
      analysis: ANALYSIS,
      posture: POSTURE,
    });

    expect(sectionHeader).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Number),
      expect.stringContaining('ESTIMATE NOTES'),
    );
  });

  it('renders deterministic posture instead of a generated score', () => {
    generateComplianceReportPDF({
      nonprofit: NONPROFIT,
      data990: DATA_990,
      analysis: ANALYSIS,
      posture: POSTURE,
    });

    expect(sectionHeader).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Number),
      '1. RECORD-DERIVED COMPLIANCE POSTURE',
    );
    expect(getMockDoc().text).not.toHaveBeenCalledWith(
      expect.stringContaining('/100'),
      expect.anything(),
      expect.anything(),
    );
  });

  it('download saves the generated PDF', () => {
    downloadComplianceReport({
      nonprofit: NONPROFIT,
      data990: DATA_990,
      analysis: ANALYSIS,
    });

    expect(getMockDoc().save).toHaveBeenCalled();
    expect(getMockDoc().save.mock.calls[0][0]).toContain('Test_Nonprofit');
    expect(trackPdfExport).toHaveBeenCalledWith('np-1', 'compliance_report');
  });
});
