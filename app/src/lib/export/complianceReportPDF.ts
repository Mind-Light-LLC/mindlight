/**
 * Tax and 990 working-paper PDF for CPA handoff.
 * Uses shared pdfHelpers primitives.
 */

import {
  DARK,
  GRAY,
  GREEN,
  RED,
  MARGIN,
  fmt,
  createDoc,
  addPageHeader,
  addFooter,
  checkPageBreak,
  writeBlock,
  sectionHeader,
  tableHeader,
  type RGB,
} from './pdfHelpers';

/** Named warning/info accents to keep RGB tuple inference clean at spread sites
 *  (doc.setTextColor(...AMBER)). Inline number[] literals widen to number[] and
 *  fail jsPDF's fixed-arity setTextColor signature. */
const AMBER: RGB = [245, 158, 11] as const;
const BLUE: RGB = [59, 130, 246] as const;
import { trackPdfExport } from '../usageTracker';
import type { CompliancePosture } from '@mindlight/compliance';

interface ComplianceRiskFlag {
  severity?: string;
  title?: string;
  irsReference?: string;
  detail?: string;
}

interface ComplianceFunctionalExpenseAnalysis {
  programRatio?: number;
  managementRatio?: number;
  fundraisingRatio?: number;
  nationalAverage?: {
    program?: number;
    management?: number;
    fundraising?: number;
  };
  commentary?: string;
}

interface ComplianceRecommendation {
  priority?: string;
  title?: string;
  action?: string;
  impact?: string;
}

interface ComplianceData990 {
  contributions?: number;
  programRevenue?: number;
  totalRevenue?: number;
  totalExpenses?: number;
  totalAssets?: number;
  cashOnHand?: number;
  netAssets?: number;
  estimatedLines?: string[];
}

interface ComplianceNonprofit {
  name?: string;
  ein?: string;
  id?: string;
}

interface ComplianceAnalysis {
  governanceFlags?: unknown[];
  issues?: unknown[];
  recommendations?: ComplianceRecommendation[];
  strategicNotes?: unknown[];
  summary?: string;
  riskFlags?: ComplianceRiskFlag[];
  functionalExpenseAnalysis?: ComplianceFunctionalExpenseAnalysis;
  partIIINarrative?: string;
  scheduleRequirements?: string[];
}

interface ComplianceReportInput {
  nonprofit: ComplianceNonprofit;
  data990?: ComplianceData990;
  analysis?: ComplianceAnalysis;
  posture?: CompliancePosture | null;
}

/**
 * Generate a working-paper PDF from deterministic posture and draft content.
 */
export function generateComplianceReportPDF({
  nonprofit,
  data990 = {},
  analysis = {},
  posture = null,
}: ComplianceReportInput) {
  const doc = createDoc();
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN * 2;
  const orgName = nonprofit?.name || 'Organization';
  const fiscalYear = new Date().getFullYear();

  let y = addPageHeader(
    doc,
    'Tax & 990 Working Paper',
    `${orgName}  ·  FY ${fiscalYear}  ·  EIN: ${nonprofit?.ein || 'N/A'}`,
    pageWidth,
  );

  const advisoryNote = [
    'Working paper only.',
    'This export combines live financial records where available with estimated functional expense allocations,',
    'derived balance-sheet values, and AI-authored narrative drafting.',
    'Review against your general ledger and filing package before submission.',
  ].join(' ');
  y = writeBlock(doc, advisoryNote, y, 8, [120, 90, 18], 4.5);
  y += 4;

  // ─── Section 1: deterministic posture ───
  y = sectionHeader(doc, y, '1. RECORD-DERIVED COMPLIANCE POSTURE');

  const metricW = contentWidth / 3 - 3;

  [
    {
      label: 'UNMET',
      value: posture?.counts.unmet ?? 'NOT EVALUATED',
      color: posture?.counts.unmet ? RED : DARK,
    },
    {
      label: 'AT RISK',
      value: posture?.counts.at_risk ?? 'NOT EVALUATED',
      color: posture?.counts.at_risk ? AMBER : DARK,
    },
    {
      label: 'COVERAGE',
      value: posture
        ? `${posture.coverage.judged}/${posture.coverage.total} checked`
        : 'NOT EVALUATED',
      color: DARK,
    },
  ].forEach((m, i) => {
    const x = MARGIN + i * (metricW + 4);
    doc.setFillColor(248, 248, 248);
    doc.roundedRect(x, y, metricW, 18, 2, 2, 'F');
    doc.setFontSize(6.5);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'normal');
    doc.text(m.label, x + 3, y + 5.5);
    doc.setFontSize(12);
    doc.setTextColor(...m.color);
    doc.setFont('helvetica', 'bold');
    doc.text(String(m.value), x + 3, y + 14);
  });
  y += 25;

  // ─── Section 2: AI-authored review prompts ───
  if (analysis.riskFlags?.length > 0) {
    y = sectionHeader(doc, y, '2. REVIEW PROMPTS');

    const flagCols = [
      { label: 'SEVERITY', x: MARGIN + 3 },
      { label: 'ISSUE', x: MARGIN + 30 },
      { label: 'IRS REFERENCE', x: MARGIN + 130 },
    ];
    y = tableHeader(doc, y, flagCols, pageWidth);

    analysis.riskFlags.forEach((flag) => {
      y = checkPageBreak(doc, y, 12);
      const sevColor: RGB =
        flag.severity === 'high' ? RED : flag.severity === 'medium' ? AMBER : BLUE;
      doc.setFontSize(7.5);
      doc.setTextColor(...sevColor);
      doc.setFont('helvetica', 'bold');
      doc.text(flag.severity?.toUpperCase() || 'MEDIUM', MARGIN + 3, y);
      doc.setTextColor(50, 50, 50);
      doc.setFont('helvetica', 'normal');
      doc.text((flag.title || '').substring(0, 50), MARGIN + 30, y);
      doc.setTextColor(...GRAY);
      doc.text((flag.irsReference || '').substring(0, 20), MARGIN + 130, y);
      y += 5;
      // Detail line
      const detailLines = doc.splitTextToSize(flag.detail || '', contentWidth - 30);
      detailLines.forEach((line) => {
        y = checkPageBreak(doc, y, 5);
        doc.setFontSize(7);
        doc.setTextColor(100, 100, 100);
        doc.text(line, MARGIN + 30, y);
        y += 4;
      });
      y += 2;
    });
    y += 4;
  }

  // ─── Section 3: Functional Expense Ratios ───
  const feAnalysis = analysis.functionalExpenseAnalysis;
  if (feAnalysis) {
    y = sectionHeader(doc, y, '3. FUNCTIONAL EXPENSE RATIOS');

    const ratioCols = [
      { label: 'CATEGORY', x: MARGIN + 3 },
      { label: 'YOUR RATIO', x: MARGIN + 60 },
      { label: 'NATIONAL AVG', x: MARGIN + 100 },
      { label: 'STATUS', x: MARGIN + 140 },
    ];
    y = tableHeader(doc, y, ratioCols, pageWidth);

    [
      {
        label: 'Program Services',
        value: feAnalysis.programRatio,
        avg: feAnalysis.nationalAverage?.program || 75,
      },
      {
        label: 'Management & General',
        value: feAnalysis.managementRatio,
        avg: feAnalysis.nationalAverage?.management || 15,
      },
      {
        label: 'Fundraising',
        value: feAnalysis.fundraisingRatio,
        avg: feAnalysis.nationalAverage?.fundraising || 10,
      },
    ].forEach((row) => {
      y = checkPageBreak(doc, y, 7);
      doc.setFontSize(8);
      doc.setTextColor(50, 50, 50);
      doc.setFont('helvetica', 'normal');
      doc.text(row.label, MARGIN + 3, y);
      doc.setFont('helvetica', 'bold');
      doc.text(`${row.value}%`, MARGIN + 60, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...GRAY);
      doc.text(`${row.avg}%`, MARGIN + 100, y);
      const ok = row.label === 'Program Services' ? row.value >= row.avg : row.value <= row.avg;
      doc.setTextColor(...(ok ? GREEN : RED));
      doc.setFont('helvetica', 'bold');
      doc.text(ok ? '✓ Good' : '⚠ Review', MARGIN + 140, y);
      y += 6;
    });

    if (feAnalysis.commentary) {
      y += 2;
      y = writeBlock(doc, feAnalysis.commentary, y, 8, [80, 80, 80]);
    }
    y += 6;
  }

  // ─── Section 4: Part III Narrative ───
  const narrativeText = analysis.partIIINarrative;
  if (narrativeText) {
    y = sectionHeader(doc, y, '4. PART III — STATEMENT OF PROGRAM ACCOMPLISHMENTS');
    y = writeBlock(doc, narrativeText, y, 9, [40, 40, 40], 5.5);
    y += 6;
  }

  // ─── Section 5: 990 Pre-Fill Data ───
  y = sectionHeader(doc, y, `${narrativeText ? '5' : '4'}. FORM 990 DATA PRE-FILL`);

  const dataCols = [
    { label: 'LINE', x: MARGIN + 3 },
    { label: 'DESCRIPTION', x: MARGIN + 30 },
    { label: 'AMOUNT', x: MARGIN + 130 },
  ];
  y = tableHeader(doc, y, dataCols, pageWidth);

  [
    { line: 'Part I, 8', label: 'Total Contributions', value: data990.contributions },
    { line: 'Part I, 9', label: 'Program Service Revenue', value: data990.programRevenue },
    { line: 'Part I, 12', label: 'Total Revenue', value: data990.totalRevenue },
    { line: 'Part I, 18', label: 'Total Expenses', value: data990.totalExpenses },
    {
      line: 'Part I, 19',
      label: 'Revenue Less Expenses',
      value: Number(data990.totalRevenue || 0) - Number(data990.totalExpenses || 0),
    },
    {
      line: 'Part I, 22',
      label: 'Total Assets (EOY)',
      value: data990.totalAssets || data990.cashOnHand,
    },
    { line: 'Part X, 33', label: 'Total Net Assets', value: data990.netAssets },
  ].forEach((row) => {
    y = checkPageBreak(doc, y, 7);
    doc.setFontSize(7.5);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'normal');
    doc.text(row.line, MARGIN + 3, y);
    doc.setTextColor(50, 50, 50);
    doc.text(row.label, MARGIN + 30, y);
    doc.setTextColor(...DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(fmt(row.value), MARGIN + 130, y);
    y += 6;
  });
  y += 6;

  const hasEstimateNotes =
    Array.isArray(data990.estimatedLines) && data990.estimatedLines.length > 0;

  if (hasEstimateNotes) {
    y = sectionHeader(doc, y, `${narrativeText ? '6' : '5'}. ESTIMATE NOTES`);
    data990.estimatedLines.forEach((note) => {
      y = writeBlock(doc, `- ${note}`, y, 7.5, [100, 100, 100], 4.5);
      y += 2;
    });
  }

  // ─── Section 6: Recommendations ───
  if (analysis.recommendations?.length > 0) {
    const recommendationsSectionNumber = narrativeText
      ? hasEstimateNotes
        ? '7'
        : '6'
      : hasEstimateNotes
        ? '6'
        : '5';
    y = sectionHeader(doc, y, `${recommendationsSectionNumber}. AI RECOMMENDATIONS`);

    analysis.recommendations.forEach((rec, _i) => {
      y = checkPageBreak(doc, y, 16);
      const priColor: RGB =
        rec.priority === 'high' ? RED : rec.priority === 'medium' ? AMBER : BLUE;

      doc.setFontSize(8);
      doc.setTextColor(...priColor);
      doc.setFont('helvetica', 'bold');
      doc.text(`[${rec.priority?.toUpperCase()}]`, MARGIN + 3, y);
      doc.setTextColor(...DARK);
      doc.text(rec.title || '', MARGIN + 25, y);
      y += 5;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 80, 80);
      doc.setFontSize(7.5);
      const actionLines = doc.splitTextToSize(rec.action || '', contentWidth - 10);
      actionLines.forEach((line) => {
        y = checkPageBreak(doc, y, 5);
        doc.text(line, MARGIN + 5, y);
        y += 4;
      });

      if (rec.impact) {
        doc.setFontSize(7);
        doc.setTextColor(...GRAY);
        doc.setFont('helvetica', 'italic');
        doc.text(`Impact: ${rec.impact}`, MARGIN + 5, y);
        y += 5;
      }
      y += 2;
    });
  }

  // ─── Section 7: Required Schedules ───
  if (analysis.scheduleRequirements?.length > 0) {
    const schedulesSectionNumber = narrativeText
      ? hasEstimateNotes
        ? analysis.recommendations?.length > 0
          ? '8'
          : '7'
        : analysis.recommendations?.length > 0
          ? '7'
          : '6'
      : hasEstimateNotes
        ? analysis.recommendations?.length > 0
          ? '7'
          : '6'
        : analysis.recommendations?.length > 0
          ? '6'
          : '5';
    y = checkPageBreak(doc, y, 20);
    y = sectionHeader(doc, y, `${schedulesSectionNumber}. REQUIRED SCHEDULES`);

    analysis.scheduleRequirements.forEach((sched) => {
      y = checkPageBreak(doc, y, 6);
      doc.setFontSize(8);
      doc.setTextColor(50, 50, 50);
      doc.setFont('helvetica', 'normal');
      doc.text(`•  ${sched}`, MARGIN + 3, y);
      y += 5;
    });
  }

  addFooter(doc, orgName);
  return doc;
}

/** Download a Tax and 990 working paper. */
export function downloadComplianceReport(params) {
  const doc = generateComplianceReportPDF(params);
  const name = (params.nonprofit?.name || 'Org').replace(/\s+/g, '_');
  const fy = new Date().getFullYear();
  doc.save(`${name}_Tax_990_Working_Paper_FY${fy}.pdf`);
  trackPdfExport(params.nonprofit?.id, 'compliance_report');
}
