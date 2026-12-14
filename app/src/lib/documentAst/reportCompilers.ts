import type { Letterhead } from '@lib/export/reportStandards';
import type { FunderReportModel } from '@lib/export/funderReport/types';
import { paragraphsFromNarrative } from './grantInputs';
import type { CanonicalBlock, CanonicalDocument, CanonicalIssuer, SignatureSigner } from './types';

export function issuerFromLetterhead(letterhead: Letterhead): CanonicalIssuer {
  return {
    displayName: letterhead.displayName,
    legalName: letterhead.standards.legalName || null,
    ein: letterhead.ein,
    addressLine: letterhead.addressLine,
    phone: letterhead.phone,
    website: letterhead.website,
    logoUrl: letterhead.logoUrl,
    accentHex: letterhead.themeColor,
  };
}

export function signersFromLetterhead(letterhead: Letterhead): SignatureSigner[] {
  const candidates: Array<{ name: string; title: string }> = [
    letterhead.standards.preparer,
    letterhead.standards.reviewer,
    letterhead.standards.signer,
  ];
  return candidates
    .filter((p) => p.name.trim().length > 0)
    .map((p) => ({ name: p.name.trim(), title: p.title.trim() || 'Authorized Representative' }));
}

export interface CompileFunderReportAstOptions {
  zeroFingerprint?: boolean;
  includeVerificationSeal?: boolean;
  attested?: boolean;
  draftWatermark?: boolean;
}

/** Compile a `FunderReportModel` and issuer `Letterhead` into CanonicalDocument v1. */
export function compileFunderReportToAst(
  model: FunderReportModel,
  letterhead: Letterhead,
  options: CompileFunderReportAstOptions = {},
): CanonicalDocument {
  const zeroFingerprint = options.zeroFingerprint ?? true;
  const includeVerificationSeal = zeroFingerprint
    ? false
    : (options.includeVerificationSeal ?? true);
  const draftWatermark =
    options.draftWatermark ?? (!options.attested && letterhead.standards.footer.draftWatermark);

  const unrecordedFields = model.figures.filter((f) => f.value === null).map((f) => f.label);
  if (!model.narrative.activities) unrecordedFields.push('Activities');
  if (!model.narrative.challenges) unrecordedFields.push('Challenges');
  const warnings =
    model.outcomes.length === 0 ? ['No outcomes have been recorded against this grant yet.'] : [];

  const blocks: CanonicalBlock[] = [
    {
      kind: 'cover',
      title: 'Grant Report',
      subtitle: `${letterhead.displayName} · ${model.grantTitle}`,
      preparedFor: model.funderName,
      preparedDate: model.asOf,
    },
    {
      kind: 'key_value_grid',
      columns: 2,
      items: [
        { label: 'Prepared for', value: model.funderName },
        { label: 'Grant', value: model.grantTitle },
        { label: 'Reporting period', value: model.periodLabel },
        { label: 'Figures as of', value: model.asOf },
      ],
    },
    { kind: 'section_heading', level: 2, title: 'Funding', keepWithNext: true },
    {
      kind: 'accounting_table',
      columnWidthRatios: [0.68, 0.32],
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
      repeatHeaderOnPageBreak: true,
    },
    { kind: 'section_heading', level: 2, title: 'Outcomes', keepWithNext: true },
  ];

  if (model.outcomes.length > 0) {
    blocks.push({
      kind: 'accounting_table',
      columnWidthRatios: [0.46, 0.18, 0.18, 0.18],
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
        note: line.fromFieldReport
          ? 'Reported from the field and confirmed by a member of the team.'
          : `Source: ${line.attribution}.`,
      })),
      repeatHeaderOnPageBreak: true,
    });
  } else {
    blocks.push(...paragraphsFromNarrative('No outcomes recorded for this reporting period.'));
  }

  if (model.narrative.activities) {
    blocks.push({ kind: 'section_heading', level: 2, title: 'Activities', keepWithNext: true });
    blocks.push(...paragraphsFromNarrative(model.narrative.activities));
  }
  if (model.narrative.challenges) {
    blocks.push({ kind: 'section_heading', level: 2, title: 'Challenges', keepWithNext: true });
    blocks.push(...paragraphsFromNarrative(model.narrative.challenges));
  }

  const signers = signersFromLetterhead(letterhead);
  if (signers.length > 0) {
    blocks.push({
      kind: 'signature_certification',
      certificationText: 'Submitted on behalf of the organization for the reporting period above.',
      signers,
    });
  }

  blocks.push({
    kind: 'footnote_list',
    heading: 'Schedule Notes',
    items: model.figures.map((fig) => ({
      id: fig.key,
      label: fig.label,
      text: `${fig.label}: ${fig.provenance.formula}`,
    })),
  });

  return {
    schemaVersion: 1,
    archetype: 'funder_progress_report',
    issuer: issuerFromLetterhead(letterhead),
    recipient: { organizationName: model.funderName },
    meta: {
      title: 'Grant Report',
      subtitle: `${letterhead.displayName} · ${model.grantTitle}`,
      preparedDate: model.asOf,
      periodLabel: model.periodLabel,
      zeroFingerprint,
      includeVerificationSeal,
      draftWatermark,
    },
    blocks,
    attachments: [],
    workspaceDiagnostics: {
      blockedLabels: [...model.blockedLabels],
      unrecordedFields,
      warnings,
    },
  };
}
