/**
 * Funder Report PDF: what the grantee sends the program officer at the end of a
 * reporting period.
 *
 * Unsupported figures print "Not recorded", never zero. In `zeroFingerprint`
 * mode, readiness diagnostics stay on `CanonicalDocument.workspaceDiagnostics`
 * rather than printing red software error boxes or Mind Light seal footers.
 */

import type { jsPDF } from 'jspdf';
import {
  compileFunderReportToAst,
  parseHexColorToRgb,
  stampZeroFingerprintPdfFooter,
  type CanonicalDocument,
} from '@lib/documentAst';
import {
  DARK,
  GRAY,
  GOLD,
  RED,
  MARGIN,
  createDoc,
  addIssuerLetterhead,
  addVerificationSealFooter,
  addLine,
  checkPageBreak,
  writeBlock,
  sectionHeader,
  tableHeader,
  fmtDate,
  sha256HexSync,
  type LetterheadLogo,
  type RGB,
} from './pdfHelpers';
import { loadNonprofitLogo } from './pdfBranding';
import { letterheadFrom, type Letterhead, type LetterheadSource } from './reportStandards';
import { trackPdfExport } from '../usageTracker';
import {
  buildFunderReport,
  type FunderReportInput,
  type FunderReportModel,
} from './funderReport/model';

export interface GenerateFunderReportParams extends FunderReportInput {
  accent?: RGB;
  logo?: LetterheadLogo | null;
  letterhead?: Letterhead;
  nonprofit?: (LetterheadSource & { id?: string }) | null;
  attested?: boolean;
  verificationHash?: string;
  /** Clean external correspondence mode: suppresses red software error boxes and Mind Light seal footer. */
  zeroFingerprint?: boolean;
}

function resolveLetterhead(params: GenerateFunderReportParams): Letterhead {
  return (
    params.letterhead ??
    letterheadFrom(
      params.nonprofit
        ? { name: params.organizationName, ...params.nonprofit }
        : { name: params.organizationName },
    )
  );
}

/** Compile `GenerateFunderReportParams` directly to CanonicalDocument v1. */
export function compileFunderReportCanonicalDocument(
  params: GenerateFunderReportParams,
): CanonicalDocument {
  const model = buildFunderReport(params);
  const letterhead = resolveLetterhead(params);
  return compileFunderReportToAst(model, letterhead, {
    zeroFingerprint: params.zeroFingerprint ?? true,
    attested: params.attested,
  });
}

/** Deterministic SHA-256 digest of the report's printed facts for the verification seal. */
export function funderReportVerificationHash(model: FunderReportModel): string {
  return sha256HexSync(
    JSON.stringify({
      organizationName: model.organizationName,
      funderName: model.funderName,
      grantTitle: model.grantTitle,
      periodLabel: model.periodLabel,
      asOf: model.asOf,
      figures: model.figures.map((f) => [f.key, f.display]),
      outcomes: model.outcomes.map((o) => [o.metricName, o.targetDisplay, o.achievedDisplay]),
      blockedLabels: model.blockedLabels,
    }),
  );
}

function addGapNotice(doc: jsPDF, y: number, model: FunderReportModel, pageWidth: number): number {
  if (model.blockedLabels.length === 0) return y;
  y = checkPageBreak(doc, y, 30);
  doc.setFillColor(253, 246, 246);
  const height = 10 + model.blockedLabels.length * 5;
  doc.rect(MARGIN, y - 4, pageWidth - MARGIN * 2, height, 'F');
  doc.setFontSize(8);
  doc.setTextColor(...RED);
  doc.setFont('helvetica', 'bold');
  doc.text('This report has figures it cannot support', MARGIN + 3, y + 2);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(90, 60, 60);
  let inner = y + 7;
  model.blockedLabels.forEach((label) => {
    doc.text(`Not recorded: ${label}`, MARGIN + 3, inner);
    inner += 5;
  });
  return y + height + 4;
}

function addFundingTable(
  doc: jsPDF,
  y: number,
  model: FunderReportModel,
  pageWidth: number,
  accent?: RGB,
): number {
  y = sectionHeader(doc, y, 'FUNDING', accent);
  y = tableHeader(
    doc,
    y,
    [
      { label: 'FIGURE', x: MARGIN },
      { label: 'AMOUNT', x: pageWidth - MARGIN - 40 },
    ],
    pageWidth,
    accent,
  );
  model.figures.forEach((figure) => {
    y = checkPageBreak(doc, y, 7);
    doc.setFontSize(9);
    doc.setTextColor(...DARK);
    doc.text(figure.label, MARGIN, y);
    doc.setTextColor(...(figure.value === null ? GRAY : DARK));
    doc.text(figure.display, pageWidth - MARGIN - 40, y);
    y += 6;
  });
  return y + 4;
}

function addOutcomesTable(
  doc: jsPDF,
  y: number,
  model: FunderReportModel,
  pageWidth: number,
  accent?: RGB,
): number {
  y = sectionHeader(doc, y, 'OUTCOMES', accent);
  if (model.outcomes.length === 0) {
    y = writeBlock(
      doc,
      'No outcomes have been recorded against this grant yet. This is not a claim that nothing happened; nothing has been entered.',
      y,
      9,
      GRAY,
    );
    return y + 4;
  }
  y = tableHeader(
    doc,
    y,
    [
      { label: 'MEASURE', x: MARGIN },
      { label: 'TARGET', x: MARGIN + 78 },
      { label: 'ACHIEVED', x: MARGIN + 104 },
      { label: 'OF TARGET', x: MARGIN + 134 },
    ],
    pageWidth,
    accent,
  );
  model.outcomes.forEach((line) => {
    y = checkPageBreak(doc, y, 10);
    doc.setFontSize(9);
    doc.setTextColor(...DARK);
    const unit = line.unit ? ` (${line.unit})` : '';
    doc.text(`${line.metricName}${unit}`, MARGIN, y, { maxWidth: 74 });
    doc.setTextColor(...(line.target === null ? GRAY : DARK));
    doc.text(line.targetDisplay, MARGIN + 78, y);
    doc.setTextColor(...(line.achieved === null ? GRAY : DARK));
    doc.text(line.achievedDisplay, MARGIN + 104, y);
    doc.setTextColor(...(line.percentOfTarget === null ? GRAY : DARK));
    doc.text(
      line.percentOfTarget === null ? 'Not recorded' : `${Math.round(line.percentOfTarget)}%`,
      MARGIN + 134,
      y,
    );
    y += 5;
    doc.setFontSize(7);
    doc.setTextColor(...GRAY);
    const where = line.programName ? `${line.programName}. ` : '';
    const how = line.fromFieldReport
      ? 'Reported from the field and confirmed by a member of the team.'
      : `Source: ${line.attribution}.`;
    doc.text(`${where}${how}`, MARGIN, y, { maxWidth: pageWidth - MARGIN * 2 });
    y += 6;
  });
  return y + 4;
}

function addNarrative(
  doc: jsPDF,
  y: number,
  model: FunderReportModel,
  accent?: RGB,
  zeroFingerprint = false,
): number {
  const emptyCopy = zeroFingerprint
    ? 'Not recorded for this reporting period.'
    : 'Not yet written. This section is written by your team; nothing here is generated.';
  for (const [heading, text] of [
    ['ACTIVITIES', model.narrative.activities],
    ['CHALLENGES', model.narrative.challenges],
  ] as const) {
    y = sectionHeader(doc, y, heading, accent);
    y = writeBlock(doc, text ?? emptyCopy, y, 9, text ? ([60, 60, 60] as RGB) : GRAY) + 4;
  }
  return y;
}

function addProvenanceAppendix(
  doc: jsPDF,
  y: number,
  model: FunderReportModel,
  pageWidth: number,
  accent?: RGB,
  zeroFingerprint = false,
): number {
  y = sectionHeader(doc, y, 'HOW THESE FIGURES WERE WORKED OUT', accent);
  model.figures.forEach((figure) => {
    y = checkPageBreak(doc, y, 24);
    doc.setFontSize(9);
    doc.setTextColor(...DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(`${figure.label}: ${figure.display}`, MARGIN, y);
    doc.setFont('helvetica', 'normal');
    y += 5;
    y = writeBlock(doc, figure.provenance.formula, y, 8, [90, 90, 90], 4);
    figure.provenance.sources.forEach((source) => {
      y = checkPageBreak(doc, y, 5);
      doc.setFontSize(7);
      doc.setTextColor(...GRAY);
      const rows = typeof source.rowCount === 'number' ? ` (${source.rowCount} records)` : '';
      doc.text(`Source: ${source.label}${rows}`, MARGIN + 3, y);
      y += 4;
    });
    if (!zeroFingerprint) {
      figure.provenance.gaps.forEach((gap) => {
        y = checkPageBreak(doc, y, 6);
        doc.setFontSize(7);
        doc.setTextColor(...(gap.severity === 'blocking' ? RED : GRAY));
        doc.text(`Gap: ${gap.statement}`, MARGIN + 3, y, { maxWidth: pageWidth - MARGIN * 2 - 6 });
        y += 4;
      });
    }
    y += 3;
  });
  return y;
}

/** Build the funder report document. Pure apart from jsPDF. */
export function generateFunderReportPDF(params: GenerateFunderReportParams): jsPDF {
  const model = buildFunderReport(params);
  const letterhead = resolveLetterhead(params);
  const zeroFingerprint = params.zeroFingerprint === true;
  const doc = createDoc('p', letterhead.standards.pageSize);
  const pageWidth = doc.internal.pageSize.getWidth();
  const accent =
    params.accent ?? (zeroFingerprint ? (parseHexColorToRgb(letterhead.themeColor) ?? DARK) : GOLD);

  let y = addIssuerLetterhead(doc, {
    letterhead,
    title: 'Grant Report',
    subtitle: `${letterhead.displayName}  ·  ${model.grantTitle}`,
    accent,
    logo: params.logo ?? null,
    attested: params.attested ?? zeroFingerprint,
    serifTitle: true,
  });

  doc.setFontSize(8);
  doc.setTextColor(...GRAY);
  for (const line of [
    `Prepared for ${model.funderName}`,
    `Reporting period: ${model.periodLabel}`,
    `Figures as of ${fmtDate(model.asOf)}`,
  ]) {
    doc.text(line, MARGIN, y);
    y += 5;
  }
  addLine(doc, y + 3, accent, pageWidth);
  y += 9;

  if (!zeroFingerprint) y = addGapNotice(doc, y, model, pageWidth);
  y = addFundingTable(doc, y, model, pageWidth, accent);
  y = addOutcomesTable(doc, y, model, pageWidth, accent);
  y = addNarrative(doc, y, model, accent, zeroFingerprint);
  addProvenanceAppendix(doc, y, model, pageWidth, accent, zeroFingerprint);

  if (zeroFingerprint) {
    stampZeroFingerprintPdfFooter(doc, letterhead, addLine);
  } else {
    const sha256 = params.verificationHash ?? funderReportVerificationHash(model);
    addVerificationSealFooter(doc, {
      letterhead,
      orgName: letterhead.displayName,
      sha256,
      attested: params.attested,
    });
  }
  return doc;
}

/** Build and save. The house `download*` pattern, matching the other exporters. */
export async function downloadFunderReport(
  params: GenerateFunderReportParams & {
    nonprofit?: (LetterheadSource & { id?: string; logo_url?: string | null }) | null;
  },
): Promise<void> {
  const logo = params.logo ?? (await loadNonprofitLogo(params.nonprofit));
  const doc = generateFunderReportPDF({ ...params, logo });
  const org = (params.organizationName || 'Organization').replace(/\s+/g, '_');
  const funder = (params.funderName || 'Funder').replace(/\s+/g, '_');
  doc.save(`${org}_Grant_Report_${funder}.pdf`);
  trackPdfExport(params.nonprofit?.id, 'funder_report');
}
