import type { Letterhead } from '@lib/export/reportStandards';
import type { PacketPreviewMetadata, PacketPreviewSection } from '@lib/export/packetPdfBuilder';
import { paragraphsFromNarrative } from './grantInputs';
import { issuerFromLetterhead, signersFromLetterhead } from './reportCompilers';
import type { CanonicalBlock, CanonicalDocument, CanonicalDocumentArchetype } from './types';

export interface CompilePacketAstOptions {
  title?: string;
  subtitle?: string | null;
  preparedDate?: string;
  periodLabel?: string | null;
  archetype?: CanonicalDocumentArchetype;
  metadata?: readonly PacketPreviewMetadata[];
  blockedLabels?: readonly string[];
  zeroFingerprint?: boolean;
  includeVerificationSeal?: boolean;
  attested?: boolean;
  draftWatermark?: boolean;
}

/** Compile `PacketPreviewSection[]` and issuer `Letterhead` into CanonicalDocument v1. */
export function compilePacketToAst(
  sections: readonly PacketPreviewSection[],
  letterhead: Letterhead,
  options: CompilePacketAstOptions = {},
): CanonicalDocument {
  const zeroFingerprint = options.zeroFingerprint ?? true;
  const includeVerificationSeal = zeroFingerprint
    ? false
    : (options.includeVerificationSeal ?? true);
  const title = options.title?.trim() || 'Board Packet';
  const preparedDate = options.preparedDate ?? new Date().toISOString().slice(0, 10);
  const unrecordedFields: string[] = [];
  const warnings: string[] = [];

  const blocks: CanonicalBlock[] = [
    { kind: 'cover', title, subtitle: options.subtitle ?? null, preparedDate },
  ];

  if (options.metadata && options.metadata.length > 0) {
    blocks.push({
      kind: 'key_value_grid',
      columns: 2,
      items: options.metadata.map((m) => ({ label: m.label, value: m.value })),
    });
  }

  for (const section of sections) {
    blocks.push({
      kind: 'section_heading',
      id: section.id,
      level: 2,
      title: section.heading,
      keepWithNext: true,
    });
    if (section.rows && section.rows.length > 0) {
      for (const row of section.rows) {
        if (row.value === null) unrecordedFields.push(`${section.heading}: ${row.label}`);
      }
      blocks.push({
        kind: 'accounting_table',
        columnWidthRatios: [0.66, 0.34],
        columns: [
          {
            key: 'label',
            label: 'Item',
            align: 'left',
            format: 'text',
            cpaFirstAndTotalCurrencySymbol: false,
          },
          {
            key: 'value',
            label: 'Amount / Value',
            align: 'right',
            format: 'text',
            cpaFirstAndTotalCurrencySymbol: false,
          },
        ],
        rows: section.rows.map((row) => ({
          kind: 'data',
          cells: [row.label, row.value ?? 'Not recorded'],
          note: row.note ?? null,
        })),
        repeatHeaderOnPageBreak: true,
      });
    } else if (section.body) {
      blocks.push(...paragraphsFromNarrative(section.body));
    } else if (section.emptyNote) {
      warnings.push(`${section.heading}: ${section.emptyNote}`);
      blocks.push(...paragraphsFromNarrative(section.emptyNote));
    }
  }

  const signers = signersFromLetterhead(letterhead);
  if (signers.length > 0) {
    blocks.push({
      kind: 'signature_certification',
      certificationText: 'Reviewed and attested for distribution.',
      signers,
    });
  }

  return {
    schemaVersion: 1,
    archetype: options.archetype ?? 'board_packet',
    issuer: issuerFromLetterhead(letterhead),
    recipient: null,
    meta: {
      title,
      subtitle: options.subtitle ?? null,
      preparedDate,
      periodLabel: options.periodLabel ?? null,
      zeroFingerprint,
      includeVerificationSeal,
      draftWatermark:
        options.draftWatermark ?? (!options.attested && letterhead.standards.footer.draftWatermark),
    },
    blocks,
    attachments: [],
    workspaceDiagnostics: {
      blockedLabels: [...(options.blockedLabels ?? [])],
      unrecordedFields,
      warnings,
    },
  };
}
