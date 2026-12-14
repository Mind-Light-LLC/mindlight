import { AlignmentType, BorderStyle, Paragraph, type Table, TextRun } from 'docx';
import { compileFootnoteListBlock, compileSignatureBlock } from './closingBlocks';
import {
  buildAccountingTableElements,
  buildKeyValueGridTable,
  hexToOoXmlColor,
  ptToHalfPt,
  ptToTwips,
} from './tableBuilder';
import type {
  CanonicalDocxBlock,
  CanonicalDocxParagraphAlign,
  CanonicalDocxStyleProfile,
} from './types';

export function mapParagraphAlign(
  align?: CanonicalDocxParagraphAlign | 'none',
): (typeof AlignmentType)[keyof typeof AlignmentType] {
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  return AlignmentType.LEFT;
}

export function compileCanonicalDocxBlock(
  block: CanonicalDocxBlock,
  style: CanonicalDocxStyleProfile,
  contentWidthTwips: number,
): Array<Paragraph | Table> {
  const inkColor = hexToOoXmlColor(style.palette.inkHex);
  const mutedColor = hexToOoXmlColor(style.palette.mutedInkHex, '#5c5b55');
  const accentOrRule = style.palette.accentHex
    ? hexToOoXmlColor(style.palette.accentHex, style.palette.ruleHex)
    : hexToOoXmlColor(style.palette.ruleHex, '#d9d6cd');
  const baseHalfPt = ptToHalfPt(style.typography.baseSizePt);
  const afterSpacing = ptToTwips(style.typography.paragraphSpacingPt);
  const lineTwips = Math.max(240, Math.round(style.typography.lineHeight * 240));

  if (block.kind === 'cover') {
    const out: Paragraph[] = [];
    if (block.eyebrow?.trim()) {
      out.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 40, after: 40 },
          children: [
            new TextRun({
              text: block.eyebrow.trim().toUpperCase(),
              font: style.typography.headingFamily,
              size: ptToHalfPt(Math.max(8.5, style.typography.baseSizePt - 2)),
              bold: true,
              color: mutedColor,
            }),
          ],
        }),
      );
    }
    out.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 40, after: 80 },
        children: [
          new TextRun({
            text: block.title,
            font: style.typography.headingFamily,
            size: ptToHalfPt(style.typography.baseSizePt * style.typography.headingScale[0]),
            bold: true,
            color: inkColor,
          }),
        ],
      }),
    );
    if (block.subtitle?.trim()) {
      out.push(
        new Paragraph({
          spacing: { before: 0, after: 80 },
          children: [
            new TextRun({
              text: block.subtitle.trim(),
              font: style.typography.bodyFamily,
              size: ptToHalfPt(style.typography.baseSizePt + 1),
              color: mutedColor,
            }),
          ],
        }),
      );
    }
    const metaParts = [
      block.preparedFor?.trim() ? `Prepared for ${block.preparedFor.trim()}` : null,
      block.preparedDate?.trim() || null,
    ].filter((part): part is string => Boolean(part));
    if (metaParts.length > 0) {
      out.push(
        new Paragraph({
          spacing: { before: 0, after: 180 },
          children: [
            new TextRun({
              text: metaParts.join('  |  '),
              font: style.typography.bodyFamily,
              size: ptToHalfPt(Math.max(9, style.typography.baseSizePt - 1)),
              color: mutedColor,
            }),
          ],
        }),
      );
    }
    return out;
  }

  if (block.kind === 'letter_salutation') {
    const out: Paragraph[] = [
      new Paragraph({
        spacing: { before: 40, after: 160 },
        children: [
          new TextRun({
            text: block.dateLine,
            font: style.typography.bodyFamily,
            size: baseHalfPt,
            color: inkColor,
          }),
        ],
      }),
    ];
    block.recipientLines.forEach((line, idx) => {
      out.push(
        new Paragraph({
          spacing: { before: 0, after: idx === block.recipientLines.length - 1 ? 160 : 20 },
          children: [
            new TextRun({
              text: line,
              font: style.typography.bodyFamily,
              size: baseHalfPt,
              color: inkColor,
            }),
          ],
        }),
      );
    });
    if (block.subjectLine?.trim()) {
      const rawSubj = block.subjectLine.trim();
      const subjText = /^(re|subject):/i.test(rawSubj) ? rawSubj : `Re: ${rawSubj}`;
      out.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 0, after: 160 },
          children: [
            new TextRun({
              text: subjText,
              font: style.typography.headingFamily,
              size: baseHalfPt,
              bold: true,
              color: inkColor,
            }),
          ],
        }),
      );
    }
    out.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 0, after: afterSpacing },
        children: [
          new TextRun({
            text: block.salutation,
            font: style.typography.bodyFamily,
            size: baseHalfPt,
            color: inkColor,
          }),
        ],
      }),
    );
    return out;
  }

  if (block.kind === 'section_heading') {
    const scale = style.typography.headingScale[block.level - 1] ?? 1.15;
    const headingText = block.numberLabel?.trim()
      ? `${block.numberLabel.trim()}. ${block.title}`
      : block.title;
    return [
      new Paragraph({
        keepNext: true,
        spacing: { before: block.level === 1 ? 240 : 180, after: 80 },
        border:
          block.level === 1
            ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: accentOrRule, space: 4 } }
            : undefined,
        children: [
          new TextRun({
            text: headingText,
            font: style.typography.headingFamily,
            size: ptToHalfPt(style.typography.baseSizePt * scale),
            bold: true,
            color: inkColor,
          }),
        ],
      }),
    ];
  }

  if (block.kind === 'paragraph') {
    const runs: TextRun[] = [];
    if (block.listItem) {
      const marker = block.listItem.ordered ? `${block.listItem.index ?? 1}. ` : '• ';
      runs.push(
        new TextRun({
          text: marker,
          font: style.typography.bodyFamily,
          size: baseHalfPt,
          bold: block.listItem.ordered,
          color: inkColor,
        }),
      );
    }
    for (const run of block.runs) {
      runs.push(
        new TextRun({
          text: run.text,
          font: run.monospace ? style.typography.monoFamily : style.typography.bodyFamily,
          size: baseHalfPt,
          bold: Boolean(run.bold),
          italics: Boolean(run.italic),
          color: inkColor,
        }),
      );
      if (run.footnoteRef?.trim()) {
        runs.push(
          new TextRun({
            text: `[${run.footnoteRef.trim()}]`,
            font: style.typography.bodyFamily,
            size: ptToHalfPt(Math.max(8, style.typography.baseSizePt - 2)),
            superScript: true,
            color: mutedColor,
          }),
        );
      }
    }
    const indentLeft = Math.max(0, (block.indentLevel ?? 0) + (block.listItem ? 1 : 0)) * 360;
    return [
      new Paragraph({
        alignment: mapParagraphAlign(block.align),
        indent: indentLeft > 0 ? { left: indentLeft } : undefined,
        spacing: { after: afterSpacing, line: lineTwips },
        children: runs,
      }),
    ];
  }

  if (block.kind === 'key_value_grid') {
    const grid = buildKeyValueGridTable(block, style, contentWidthTwips);
    return grid ? [grid] : [];
  }

  if (block.kind === 'accounting_table') {
    return buildAccountingTableElements(block, style, contentWidthTwips);
  }

  if (block.kind === 'signature_certification') {
    return compileSignatureBlock(block, style);
  }

  return compileFootnoteListBlock(block, style);
}
