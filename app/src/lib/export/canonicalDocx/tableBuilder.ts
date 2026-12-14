import {
  AlignmentType,
  BorderStyle,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  ACCOUNTING_NOT_RECORDED,
  computeColumnWidthsTwips,
  formatAccountingDocxCell,
  formatCpaCurrencyCents,
  type FormattedDocxCell,
  hexToOoXmlColor,
  ptToHalfPt,
  ptToTwips,
} from './tableFormatting';
import type {
  CanonicalDocxAccountingTableBlock,
  CanonicalDocxColumnAlign,
  CanonicalDocxKeyValueGridBlock,
  CanonicalDocxRuleBelow,
  CanonicalDocxStyleProfile,
} from './types';

export {
  ACCOUNTING_NOT_RECORDED,
  computeColumnWidthsTwips,
  formatCpaCurrencyCents,
  hexToOoXmlColor,
  ptToHalfPt,
  ptToTwips,
};

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;

const CLEAR_TABLE_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
} as const;

function mapColumnAlign(
  align: CanonicalDocxColumnAlign,
  isNumericFormat: boolean,
): (typeof AlignmentType)[keyof typeof AlignmentType] {
  if (align === 'right' || isNumericFormat) return AlignmentType.RIGHT;
  if (align === 'center') return AlignmentType.CENTER;
  return AlignmentType.LEFT;
}

export function buildAccountingTableElements(
  block: CanonicalDocxAccountingTableBlock,
  style: CanonicalDocxStyleProfile,
  contentWidthTwips: number,
): Array<Paragraph | Table> {
  if (block.columns.length === 0) return [];

  const elements: Array<Paragraph | Table> = [];
  const inkColor = hexToOoXmlColor(style.palette.inkHex);
  const mutedColor = hexToOoXmlColor(style.palette.mutedInkHex, '#5c5b55');
  const ruleColor = hexToOoXmlColor(style.palette.ruleHex, '#d9d6cd');
  const accentOrInk = style.palette.accentHex
    ? hexToOoXmlColor(style.palette.accentHex, style.palette.inkHex)
    : inkColor;
  const bodySizeHalfPt = ptToHalfPt(style.typography.baseSizePt);
  const smallSizeHalfPt = ptToHalfPt(Math.max(8, style.typography.baseSizePt - 1.5));

  if (block.caption && block.caption.trim().length > 0) {
    elements.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 160, after: 80 },
        children: [
          new TextRun({
            text: block.caption.trim(),
            font: style.typography.headingFamily,
            size: bodySizeHalfPt,
            bold: true,
            color: inkColor,
          }),
        ],
      }),
    );
  }

  const colWidths = computeColumnWidthsTwips(
    block.columnWidthRatios,
    block.columns,
    contentWidthTwips,
  );

  const headerRow = new TableRow({
    tableHeader: block.repeatHeaderOnPageBreak !== false,
    cantSplit: true,
    children: block.columns.map(
      (col, idx) =>
        new TableCell({
          width: { size: colWidths[idx], type: WidthType.DXA },
          margins: { top: 90, bottom: 90, left: 90, right: 90 },
          shading:
            style.tableStyle === 'tinted_header'
              ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F3EF' }
              : undefined,
          borders: {
            top:
              style.tableStyle === 'classic_accounting'
                ? { style: BorderStyle.SINGLE, size: 6, color: inkColor }
                : NO_BORDER,
            bottom: {
              style: BorderStyle.SINGLE,
              size: style.tableStyle === 'minimal_rules' ? 6 : 8,
              color: style.tableStyle === 'minimal_rules' ? ruleColor : accentOrInk,
            },
            left: NO_BORDER,
            right: NO_BORDER,
          },
          children: [
            new Paragraph({
              alignment: mapColumnAlign(col.align, col.format !== 'text'),
              keepNext: true,
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: col.label,
                  font: style.typography.headingFamily,
                  size: smallSizeHalfPt,
                  bold: true,
                  color: inkColor,
                }),
              ],
            }),
          ],
        }),
    ),
  });

  const seenNumericDataInCol = block.columns.map(() => false);

  const bodyRows = block.rows.map((row) => {
    const effectiveRuleAbove =
      row.ruleAbove ?? (row.kind === 'subtotal' || row.kind === 'total' ? 'single' : 'none');
    const effectiveRuleBelow: CanonicalDocxRuleBelow =
      row.ruleBelow ?? (row.kind === 'total' ? 'double' : 'none');
    const isEmphasis =
      row.kind === 'subtotal' || row.kind === 'total' || row.kind === 'section_group';

    const topBorder =
      effectiveRuleAbove === 'single'
        ? { style: BorderStyle.SINGLE, size: 6, color: inkColor }
        : NO_BORDER;
    const bottomBorder =
      effectiveRuleBelow === 'double'
        ? { style: BorderStyle.DOUBLE, size: 12, color: inkColor }
        : effectiveRuleBelow === 'single'
          ? { style: BorderStyle.SINGLE, size: 6, color: inkColor }
          : style.tableStyle === 'classic_accounting'
            ? NO_BORDER
            : { style: BorderStyle.SINGLE, size: 2, color: ruleColor };

    return new TableRow({
      cantSplit: true,
      children: block.columns.map((col, colIdx) => {
        const raw = row.cells[colIdx] ?? null;
        const isNumericData =
          row.kind === 'data' && typeof raw === 'number' && Number.isFinite(raw);
        const isFirstNumericDataRow = isNumericData && !seenNumericDataInCol[colIdx];
        if (isFirstNumericDataRow) seenNumericDataInCol[colIdx] = true;

        const formatted: FormattedDocxCell =
          row.kind === 'section_group'
            ? { text: colIdx === 0 && raw !== null ? String(raw) : '', isMissing: false }
            : formatAccountingDocxCell(raw, col, {
                isFirstNumericDataRow,
                rowKind: row.kind,
                ruleBelow: effectiveRuleBelow,
              });

        const cellParagraphs: Paragraph[] = [
          new Paragraph({
            alignment: mapColumnAlign(
              col.align,
              col.format !== 'text' && row.kind !== 'section_group',
            ),
            keepNext: row.kind === 'section_group',
            spacing: { before: 20, after: 20 },
            children: [
              new TextRun({
                text: formatted.text,
                font: style.typography.bodyFamily,
                size: bodySizeHalfPt,
                bold: isEmphasis && !formatted.isMissing,
                italics: formatted.isMissing,
                color: formatted.isMissing ? mutedColor : inkColor,
              }),
            ],
          }),
        ];

        if (colIdx === 0 && row.note?.trim()) {
          cellParagraphs.push(
            new Paragraph({
              spacing: { before: 0, after: 20 },
              children: [
                new TextRun({
                  text: row.note.trim(),
                  font: style.typography.bodyFamily,
                  size: smallSizeHalfPt,
                  color: mutedColor,
                }),
              ],
            }),
          );
        }

        return new TableCell({
          width: { size: colWidths[colIdx], type: WidthType.DXA },
          margins: { top: 75, bottom: 75, left: 90, right: 90 },
          borders: { top: topBorder, bottom: bottomBorder, left: NO_BORDER, right: NO_BORDER },
          children: cellParagraphs,
        });
      }),
    });
  });

  elements.push(
    new Table({
      width: { size: contentWidthTwips, type: WidthType.DXA },
      columnWidths: colWidths,
      borders: CLEAR_TABLE_BORDERS,
      rows: [headerRow, ...bodyRows],
    }),
  );

  return elements;
}

export function buildKeyValueGridTable(
  block: CanonicalDocxKeyValueGridBlock,
  style: CanonicalDocxStyleProfile,
  contentWidthTwips: number,
): Table | null {
  if (block.items.length === 0) return null;
  const colCount = block.columns ?? 2;
  const baseColWidth = Math.floor(contentWidthTwips / colCount);
  const colWidths = Array.from({ length: colCount }, (_, idx) =>
    idx === colCount - 1 ? contentWidthTwips - baseColWidth * (colCount - 1) : baseColWidth,
  );
  const inkColor = hexToOoXmlColor(style.palette.inkHex);
  const mutedColor = hexToOoXmlColor(style.palette.mutedInkHex, '#5c5b55');
  const ruleColor = hexToOoXmlColor(style.palette.ruleHex, '#d9d6cd');
  const smallHalfPt = ptToHalfPt(Math.max(8.5, style.typography.baseSizePt - 1));

  const rows: TableRow[] = [];
  for (let i = 0; i < block.items.length; i += colCount) {
    const slice = block.items.slice(i, i + colCount);
    rows.push(
      new TableRow({
        cantSplit: true,
        children: colWidths.map((width, idx) => {
          const item = slice[idx];
          return new TableCell({
            width: { size: width, type: WidthType.DXA },
            margins: { top: 60, bottom: 60, left: 60, right: 120 },
            borders: {
              top: NO_BORDER,
              bottom: { style: BorderStyle.SINGLE, size: 4, color: ruleColor },
              left: NO_BORDER,
              right: NO_BORDER,
            },
            children: item
              ? [
                  new Paragraph({
                    spacing: { before: 0, after: 20 },
                    children: [
                      new TextRun({
                        text: `${item.label}: `,
                        font: style.typography.headingFamily,
                        size: smallHalfPt,
                        bold: true,
                        color: inkColor,
                      }),
                      new TextRun({
                        text: item.value,
                        font: style.typography.bodyFamily,
                        size: smallHalfPt,
                        color: mutedColor,
                      }),
                    ],
                  }),
                ]
              : [new Paragraph({ children: [] })],
          });
        }),
      }),
    );
  }

  return new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: CLEAR_TABLE_BORDERS,
    rows,
  });
}
