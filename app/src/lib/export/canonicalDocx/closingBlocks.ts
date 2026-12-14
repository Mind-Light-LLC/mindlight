import { BorderStyle, Paragraph, TextRun } from 'docx';
import { hexToOoXmlColor, ptToHalfPt, ptToTwips } from './tableBuilder';
import type {
  CanonicalDocxFootnoteListBlock,
  CanonicalDocxSignatureBlock,
  CanonicalDocxStyleProfile,
} from './types';

export function compileSignatureBlock(
  block: CanonicalDocxSignatureBlock,
  style: CanonicalDocxStyleProfile,
): Paragraph[] {
  const inkColor = hexToOoXmlColor(style.palette.inkHex);
  const baseHalfPt = ptToHalfPt(style.typography.baseSizePt);
  const lineTwips = Math.max(240, Math.round(style.typography.lineHeight * 240));
  const out: Paragraph[] = [];

  if (block.heading?.trim()) {
    out.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 220, after: 80 },
        children: [
          new TextRun({
            text: block.heading.trim(),
            font: style.typography.headingFamily,
            size: ptToHalfPt(style.typography.baseSizePt * style.typography.headingScale[2]),
            bold: true,
            color: inkColor,
          }),
        ],
      }),
    );
  }
  out.push(
    new Paragraph({
      keepNext: block.signers.length > 0,
      spacing: { before: 40, after: 200, line: lineTwips },
      children: [
        new TextRun({
          text: block.certificationText,
          font: style.typography.bodyFamily,
          size: baseHalfPt,
          color: inkColor,
        }),
      ],
    }),
  );
  for (const signer of block.signers) {
    const signerLabel = [signer.name.trim(), signer.title.trim()].filter(Boolean).join(', ');
    const dateSuffix = signer.dateLabel?.trim()
      ? `     ${signer.dateLabel.trim()}: ____________`
      : '';
    out.push(
      new Paragraph({
        keepLines: true,
        spacing: { before: 240, after: 120 },
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: inkColor, space: 4 } },
        children: [
          new TextRun({
            text: `${signerLabel || 'Authorized Representative'}${dateSuffix}`,
            font: style.typography.bodyFamily,
            size: ptToHalfPt(Math.max(9, style.typography.baseSizePt - 1)),
            color: inkColor,
          }),
        ],
      }),
    );
  }
  return out;
}

export function compileFootnoteListBlock(
  block: CanonicalDocxFootnoteListBlock,
  style: CanonicalDocxStyleProfile,
): Paragraph[] {
  if (block.items.length === 0) return [];
  const inkColor = hexToOoXmlColor(style.palette.inkHex);
  const mutedColor = hexToOoXmlColor(style.palette.mutedInkHex, '#5c5b55');
  const accentOrRule = style.palette.accentHex
    ? hexToOoXmlColor(style.palette.accentHex, style.palette.ruleHex)
    : hexToOoXmlColor(style.palette.ruleHex, '#d9d6cd');
  const smallSize = ptToHalfPt(Math.max(8.5, style.typography.baseSizePt - 2));

  const out: Paragraph[] = [
    new Paragraph({
      keepNext: true,
      spacing: { before: 200, after: 60 },
      border: { top: { style: BorderStyle.SINGLE, size: 4, color: accentOrRule, space: 4 } },
      children: [
        new TextRun({
          text: block.heading?.trim() || 'Notes',
          font: style.typography.headingFamily,
          size: ptToHalfPt(Math.max(9, style.typography.baseSizePt - 1)),
          bold: true,
          color: inkColor,
        }),
      ],
    }),
  ];
  for (const item of block.items) {
    const prefix = item.label?.trim() || item.id;
    out.push(
      new Paragraph({
        spacing: { before: 0, after: ptToTwips(2) },
        children: [
          new TextRun({
            text: `[${prefix}] `,
            font: style.typography.headingFamily,
            size: smallSize,
            bold: true,
            color: mutedColor,
          }),
          new TextRun({
            text: item.text,
            font: style.typography.bodyFamily,
            size: smallSize,
            color: mutedColor,
          }),
        ],
      }),
    );
  }
  return out;
}
