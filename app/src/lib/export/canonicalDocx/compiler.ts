import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  Paragraph,
  type Table,
  TextRun,
} from 'docx';
import { compileCanonicalDocxBlock, mapParagraphAlign } from './blockCompiler';
import { resolveCanonicalDocxStyleProfile } from './styleResolver';
import { hexToOoXmlColor, ptToHalfPt, ptToTwips } from './tableBuilder';
import {
  CANONICAL_DOCX_MIME,
  type CanonicalDocxDocument,
  type CanonicalDocxStyleOverrides,
  type CanonicalDocxStyleProfile,
} from './types';

export { resolveCanonicalDocxStyleProfile };

const PAGE_DIMENSIONS_TWIPS = {
  letter: { width: 12240, height: 15840 },
  a4: { width: 11906, height: 16838 },
} as const;

function buildFirstPageHeader(
  doc: CanonicalDocxDocument,
  style: CanonicalDocxStyleProfile,
): Header {
  const inkColor = hexToOoXmlColor(style.palette.inkHex);
  const mutedColor = hexToOoXmlColor(style.palette.mutedInkHex, '#5c5b55');
  const ruleColor = style.palette.accentHex
    ? hexToOoXmlColor(style.palette.accentHex, style.palette.ruleHex)
    : hexToOoXmlColor(style.palette.ruleHex, '#d9d6cd');
  const align = mapParagraphAlign(
    style.letterheadLayout.logoAlignment === 'none' ? 'left' : style.letterheadLayout.logoAlignment,
  );
  const orgName = doc.issuer.legalName?.trim() || doc.issuer.displayName.trim() || 'Organization';
  const details = [
    doc.issuer.addressLine?.trim() || null,
    doc.issuer.ein?.trim() ? `EIN ${doc.issuer.ein.trim()}` : null,
    doc.issuer.phone?.trim() || null,
    doc.issuer.website?.trim() || null,
  ].filter((part): part is string => Boolean(part));

  const titleRuns: TextRun[] = [
    new TextRun({
      text: orgName,
      font: style.typography.headingFamily,
      size: ptToHalfPt(style.typography.baseSizePt + 1.5),
      bold: true,
      color: inkColor,
    }),
  ];
  if (doc.meta.draftWatermark) {
    titleRuns.push(
      new TextRun({
        text: '   [DRAFT]',
        font: style.typography.headingFamily,
        size: ptToHalfPt(Math.max(8.5, style.typography.baseSizePt - 1)),
        bold: true,
        color: mutedColor,
      }),
    );
  }

  const ruleBorder = style.letterheadLayout.showFirstPageRule
    ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: ruleColor, space: 6 } }
    : undefined;

  const paragraphs: Paragraph[] = [
    new Paragraph({
      alignment: align,
      spacing: { before: 0, after: details.length > 0 ? 30 : 120 },
      border: details.length === 0 ? ruleBorder : undefined,
      children: titleRuns,
    }),
  ];

  if (details.length > 0) {
    paragraphs.push(
      new Paragraph({
        alignment: align,
        spacing: { before: 0, after: 120 },
        border: ruleBorder,
        children: [
          new TextRun({
            text: details.join('  |  '),
            font: style.typography.bodyFamily,
            size: ptToHalfPt(Math.max(8.5, style.typography.baseSizePt - 2)),
            color: mutedColor,
          }),
        ],
      }),
    );
  }

  return new Header({ children: paragraphs });
}

function buildRunningHeader(doc: CanonicalDocxDocument, style: CanonicalDocxStyleProfile): Header {
  if (!style.letterheadLayout.runningHeaderOnSubsequentPages) {
    return new Header({ children: [new Paragraph({ children: [] })] });
  }
  const mutedColor = hexToOoXmlColor(style.palette.mutedInkHex, '#5c5b55');
  const ruleColor = hexToOoXmlColor(style.palette.ruleHex, '#d9d6cd');
  const label = [
    doc.issuer.displayName.trim(),
    doc.meta.title.trim(),
    doc.meta.draftWatermark ? 'DRAFT' : null,
  ]
    .filter((v): v is string => Boolean(v))
    .join('  |  ');

  return new Header({
    children: [
      new Paragraph({
        spacing: { before: 0, after: 100 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: ruleColor, space: 4 } },
        children: [
          new TextRun({
            text: label,
            font: style.typography.bodyFamily,
            size: ptToHalfPt(Math.max(8.5, style.typography.baseSizePt - 2)),
            color: mutedColor,
          }),
        ],
      }),
    ],
  });
}

function buildPageFooter(
  doc: CanonicalDocxDocument,
  style: CanonicalDocxStyleProfile,
  isFirstPage: boolean,
): Footer {
  const numStyle = style.letterheadLayout.pageNumberStyle;
  const showNumbers =
    numStyle === 'page_x_of_y' ||
    numStyle === 'numeric_only' ||
    (numStyle === 'omit_first_page' && !isFirstPage);
  const showSeal = !style.zeroFingerprint && doc.meta.includeVerificationSeal;

  if (!showNumbers && !showSeal) {
    return new Footer({ children: [new Paragraph({ children: [] })] });
  }

  const mutedColor = hexToOoXmlColor(style.palette.mutedInkHex, '#5c5b55');
  const smallSize = ptToHalfPt(Math.max(8, style.typography.baseSizePt - 2));
  const children: TextRun[] = [];

  if (showSeal) {
    children.push(
      new TextRun({
        text: showNumbers ? 'Verified by Mind Light  |  ' : 'Verified by Mind Light',
        font: style.typography.bodyFamily,
        size: smallSize,
        color: mutedColor,
      }),
    );
  }

  if (showNumbers) {
    const pageParts =
      numStyle === 'numeric_only'
        ? [PageNumber.CURRENT]
        : ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES];
    children.push(
      new TextRun({
        children: pageParts,
        font: style.typography.bodyFamily,
        size: smallSize,
        color: mutedColor,
      }),
    );
  }

  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 80, after: 0 },
        children,
      }),
    ],
  });
}

export async function renderCanonicalDocumentDocx(
  doc: CanonicalDocxDocument,
  styleProfile?: Partial<CanonicalDocxStyleProfile> | CanonicalDocxStyleOverrides,
): Promise<Blob> {
  const style = resolveCanonicalDocxStyleProfile(doc, styleProfile);
  const pageDims = PAGE_DIMENSIONS_TWIPS[style.pageSize];
  const marginsTwips = {
    top: ptToTwips(style.marginsPt.top),
    right: ptToTwips(style.marginsPt.right),
    bottom: ptToTwips(style.marginsPt.bottom),
    left: ptToTwips(style.marginsPt.left),
  };
  const contentWidthTwips = Math.max(2160, pageDims.width - marginsTwips.left - marginsTwips.right);

  const useTitlePage =
    style.letterheadLayout.runningHeaderOnSubsequentPages ||
    style.letterheadLayout.showFirstPageRule ||
    style.letterheadLayout.pageNumberStyle === 'omit_first_page';

  const issuerCreator =
    doc.issuer.legalName?.trim() || doc.issuer.displayName.trim() || 'Organization';
  const creator = style.zeroFingerprint ? issuerCreator : 'Mind Light';
  const inkColor = hexToOoXmlColor(style.palette.inkHex);

  const children: Array<Paragraph | Table> = [];
  for (const block of doc.blocks) {
    children.push(...compileCanonicalDocxBlock(block, style, contentWidthTwips));
  }
  if (children.length === 0) {
    children.push(new Paragraph({ children: [] }));
  }

  const firstHeader = buildFirstPageHeader(doc, style);
  const defaultHeader = useTitlePage ? buildRunningHeader(doc, style) : firstHeader;
  const firstFooter = buildPageFooter(doc, style, true);
  const defaultFooter = useTitlePage ? buildPageFooter(doc, style, false) : firstFooter;

  const wordDoc = new Document({
    creator,
    lastModifiedBy: creator,
    title: doc.meta.title,
    styles: {
      default: {
        document: {
          run: {
            font: style.typography.bodyFamily,
            size: ptToHalfPt(style.typography.baseSizePt),
            color: inkColor,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          titlePage: useTitlePage,
          page: {
            size: { width: pageDims.width, height: pageDims.height },
            margin: marginsTwips,
          },
        },
        headers: useTitlePage
          ? { first: firstHeader, default: defaultHeader }
          : { default: defaultHeader },
        footers: useTitlePage
          ? { first: firstFooter, default: defaultFooter }
          : { default: defaultFooter },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(wordDoc);
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return new Blob([copy.buffer], { type: CANONICAL_DOCX_MIME });
}
