import type { FunderReportModel } from '@lib/export/funderReport/model';
import type { Letterhead } from '@lib/export/reportStandards';
import {
  buildGrantApplicationCanonicalDocument,
  type GrantApplicationCanonicalInput,
  issuerFromLetterhead,
  narrativeParagraphs,
} from './grantBuilder';
import type { CanonicalDocxBlock, CanonicalDocxDocument, CanonicalDocxSigner } from './types';

export { buildGrantApplicationCanonicalDocument, type GrantApplicationCanonicalInput };

function signersFromLetterhead(letterhead: Letterhead): CanonicalDocxSigner[] {
  return [letterhead.standards.preparer, letterhead.standards.reviewer, letterhead.standards.signer]
    .filter((person) => person.name.trim().length > 0)
    .map((person) => ({
      name: person.name.trim(),
      title: person.title.trim() || 'Authorized Representative',
    }));
}

export function buildFunderReportCanonicalDocument(
  model: FunderReportModel,
  letterhead: Letterhead,
  options: { attested?: boolean; zeroFingerprint?: boolean } = {},
): CanonicalDocxDocument {
  const zeroFingerprint = options.zeroFingerprint ?? true;
  const draftWatermark = !options.attested && letterhead.standards.footer.draftWatermark;
  const preparedDate = model.asOf.slice(0, 10);

  const blocks: CanonicalDocxBlock[] = [
    {
      kind: 'cover',
      title: 'Grant Report',
      subtitle: `${letterhead.displayName} · ${model.grantTitle}`,
      preparedFor: model.funderName,
      preparedDate,
    },
    {
      kind: 'key_value_grid',
      columns: 2,
      items: [
        { label: 'Prepared for', value: model.funderName },
        { label: 'Grant', value: model.grantTitle },
        { label: 'Reporting period', value: model.periodLabel },
        { label: 'Figures as of', value: preparedDate },
      ],
    },
    { kind: 'section_heading', level: 2, title: 'Funding', keepWithNext: true },
    {
      kind: 'accounting_table',
      columnWidthRatios: [0.68, 0.32],
      repeatHeaderOnPageBreak: true,
      columns: [
        {
          key: 'figure',
          label: 'Figure',
          align: 'left',
          format: 'text',
          cpaFirstAndTotalCurrencySymbol: false,
        },
        {
          key: 'amount',
          label: 'Amount',
          align: 'right',
          format: 'currency_cents',
          cpaFirstAndTotalCurrencySymbol: true,
        },
      ],
      rows: model.figures.map((fig) => ({
        kind: fig.key === 'remaining' ? 'total' : 'data',
        cells: [fig.label, fig.value === null ? null : Math.round(fig.value * 100)],
        ruleAbove: fig.key === 'remaining' ? 'single' : 'none',
        ruleBelow: fig.key === 'remaining' ? 'double' : 'none',
      })),
    },
    { kind: 'section_heading', level: 2, title: 'Outcomes', keepWithNext: true },
  ];

  if (model.outcomes.length > 0) {
    blocks.push({
      kind: 'accounting_table',
      columnWidthRatios: [0.46, 0.18, 0.18, 0.18],
      repeatHeaderOnPageBreak: true,
      columns: [
        {
          key: 'measure',
          label: 'Measure',
          align: 'left',
          format: 'text',
          cpaFirstAndTotalCurrencySymbol: false,
        },
        {
          key: 'target',
          label: 'Target',
          align: 'right',
          format: 'integer',
          cpaFirstAndTotalCurrencySymbol: false,
        },
        {
          key: 'achieved',
          label: 'Achieved',
          align: 'right',
          format: 'integer',
          cpaFirstAndTotalCurrencySymbol: false,
        },
        {
          key: 'of_target',
          label: 'Of Target',
          align: 'right',
          format: 'percent',
          cpaFirstAndTotalCurrencySymbol: false,
        },
      ],
      rows: model.outcomes.map((line) => ({
        kind: 'data',
        cells: [
          line.unit ? `${line.metricName} (${line.unit})` : line.metricName,
          line.target,
          line.achieved,
          line.percentOfTarget === null ? null : Math.round(line.percentOfTarget),
        ],
        note: line.programName ? `${line.programName} · ${line.attribution}` : line.attribution,
      })),
    });
  } else {
    blocks.push({
      kind: 'paragraph',
      runs: [
        {
          text: 'No outcomes have been recorded against this grant yet. Nothing has been entered.',
          italic: true,
        },
      ],
    });
  }

  blocks.push(
    { kind: 'section_heading', level: 2, title: 'Activities', keepWithNext: true },
    ...(model.narrative.activities
      ? narrativeParagraphs(model.narrative.activities)
      : [{ kind: 'paragraph' as const, runs: [{ text: 'Not recorded.', italic: true }] }]),
    { kind: 'section_heading', level: 2, title: 'Challenges', keepWithNext: true },
    ...(model.narrative.challenges
      ? narrativeParagraphs(model.narrative.challenges)
      : [{ kind: 'paragraph' as const, runs: [{ text: 'Not recorded.', italic: true }] }]),
  );

  const signers = signersFromLetterhead(letterhead);
  if (signers.length > 0) {
    blocks.push({
      kind: 'signature_certification',
      heading: 'Certification',
      certificationText:
        'Prepared from governed organizational financial and program records for the reporting period above.',
      signers,
    });
  }

  return {
    schemaVersion: 1,
    archetype: 'funder_progress_report',
    issuer: issuerFromLetterhead(letterhead),
    recipient: { organizationName: model.funderName },
    meta: {
      title: `Grant Report: ${model.grantTitle}`,
      subtitle: model.periodLabel,
      preparedDate,
      periodLabel: model.periodLabel,
      zeroFingerprint,
      includeVerificationSeal: !zeroFingerprint,
      draftWatermark,
    },
    blocks,
    attachments: [],
    workspaceDiagnostics: {
      blockedLabels: [...model.blockedLabels],
      unrecordedFields: model.figures.filter((f) => f.value === null).map((f) => f.label),
      warnings: [],
    },
  };
}
