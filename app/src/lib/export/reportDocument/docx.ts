import {
  embeddedWordFonts,
  wordFooterXml,
  wordFontRelationshipsXml,
  wordFontTableXml,
  wordStylesXml,
} from './docxFonts';
import {
  contentTypesXml,
  documentRelationshipsXml,
  docxAppPropertiesXml,
  docxCorePropertiesXml,
  docxRootRelationshipsXml,
  docxSettingsXml,
  escapeDocxXml,
  paginateWordTable,
  type DocxZipEntry,
  type ListDefinition,
  numberingXml,
  type WordLogoPart,
  wordLogoPart,
  wordSectionPropertiesXml,
  wordTablePageBreakXml,
  zipDocxEntries,
} from './docxPackage';
import { paragraphs, type PreparedReport } from './prepare';
import type { ReportContent, ReportParagraph, ReportRun, ReportTable } from './types';

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function color(value: string): string {
  return value.replace('#', '').toUpperCase();
}

function textXml(value: string): string {
  return value
    .split(/(\r\n|\r|\n)/)
    .map((part) =>
      part === '\r\n' || part === '\r' || part === '\n'
        ? '<w:br/>'
        : part
          ? '<w:t xml:space="preserve">' + escapeDocxXml(part) + '</w:t>'
          : '',
    )
    .join('');
}

function linkId(links: Map<string, string>, link: string): string {
  const existing = links.get(link);
  if (existing) return existing;
  const id = 'rIdLink' + (links.size + 1);
  links.set(link, id);
  return id;
}

function runXml(
  run: ReportRun,
  content: ReportContent,
  links: Map<string, string>,
  heading: boolean,
  header: boolean,
): string {
  const formatting = [
    '<w:rFonts w:ascii="' +
      escapeDocxXml(content.theme.fontBody) +
      '" w:hAnsi="' +
      escapeDocxXml(content.theme.fontBody) +
      '"/>',
    run.bold || heading || header ? '<w:b/>' : '',
    run.italic ? '<w:i/>' : '',
    run.underline ? '<w:u w:val="single"/>' : '',
    run.strike ? '<w:strike/>' : '',
    '<w:color w:val="' +
      (header ? 'FFFFFF' : color(heading ? content.theme.accentInk : content.theme.ink)) +
      '"/>',
  ]
    .filter(Boolean)
    .join('');
  const rendered =
    '<w:r><w:rPr>' + formatting + '</w:rPr>' + (textXml(run.text) || '<w:t/>') + '</w:r>';
  return run.link
    ? '<w:hyperlink r:id="' + linkId(links, run.link) + '">' + rendered + '</w:hyperlink>'
    : rendered;
}

function listDefinitions(content: ReportContent): Map<string, ListDefinition> {
  const lists = new Map<string, ListDefinition>();
  for (const paragraph of paragraphs(content)) {
    const list = paragraph.list;
    if (!list || lists.has(list.id)) continue;
    const index = lists.size;
    lists.set(list.id, {
      id: list.id,
      kind: list.kind,
      start: list.start,
      level: list.level,
      numId: index + 1,
      abstractId: index,
    });
  }
  return lists;
}

function paragraphXml(
  paragraph: ReportParagraph,
  content: ReportContent,
  links: Map<string, string>,
  lists: Map<string, ListDefinition>,
  header = false,
): string {
  const list = paragraph.list ? lists.get(paragraph.list.id) : undefined;
  if (paragraph.list && !list) throw new Error('The report list reference is missing.');
  const indent = paragraph.list
    ? (paragraph.list.level + 1) * 720
    : paragraph.indent
      ? paragraph.indent * 280
      : 0;
  const properties = [
    paragraph.heading ? '<w:pStyle w:val="Heading' + paragraph.heading + '"/>' : '',
    paragraph.align ? '<w:jc w:val="' + paragraph.align + '"/>' : '',
    list
      ? '<w:numPr><w:ilvl w:val="' +
        paragraph.list?.level +
        '"/><w:numId w:val="' +
        list.numId +
        '"/></w:numPr>'
      : '',
    indent
      ? '<w:ind w:left="' + indent + '"' + (paragraph.list ? ' w:hanging="360"' : '') + '/>'
      : '',
    '<w:spacing w:after="' + (paragraph.heading ? 180 : 120) + '" w:line="276" w:lineRule="auto"/>',
    paragraph.heading ? '<w:keepNext/>' : '',
    '<w:widowControl/>',
  ]
    .filter(Boolean)
    .join('');
  const runs = paragraph.runs
    .map((run) => runXml(run, content, links, Boolean(paragraph.heading), header))
    .join('');
  return '<w:p><w:pPr>' + properties + '</w:pPr>' + (runs || '<w:r><w:t/></w:r>') + '</w:p>';
}

function tableXml(
  table: ReportTable,
  content: ReportContent,
  links: Map<string, string>,
  lists: Map<string, ListDefinition>,
): string {
  const fragments = paginateWordTable(table);
  if (fragments.length > 1) {
    return fragments
      .map((fragment) => wordTablePageBreakXml() + tableXml(fragment, content, links, lists))
      .join('');
  }
  const first = table.rows[0];
  if (!first?.cells.length) throw new Error('The report table has no columns.');
  const width = Math.floor(10560 / first.cells.length);
  const grid = first.cells.map(() => '<w:gridCol w:w="' + width + '"/>').join('');
  const rows = table.rows
    .map((row) => {
      const cells = row.cells
        .map((cell) => {
          const paragraphs = cell.paragraphs
            .map((paragraph) => paragraphXml(paragraph, content, links, lists, row.header))
            .join('');
          const properties =
            '<w:tcPr><w:tcW w:w="' +
            width +
            '" w:type="dxa"/><w:tcMar><w:top w:w="120" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:start w:w="120" w:type="dxa"/><w:end w:w="120" w:type="dxa"/></w:tcMar><w:shd w:fill="' +
            color(row.header ? content.theme.accentInk : content.theme.ground) +
            '"/></w:tcPr>';
          return '<w:tc>' + properties + (paragraphs || '<w:p/>') + '</w:tc>';
        })
        .join('');
      const rowProperties =
        '<w:trPr>' + (row.header ? '<w:tblHeader/>' : '') + '<w:cantSplit/></w:trPr>';
      return '<w:tr>' + rowProperties + cells + '</w:tr>';
    })
    .join('');
  const borders =
    '<w:tblBorders><w:top w:val="single" w:sz="4" w:color="D9D9D9"/><w:left w:val="single" w:sz="4" w:color="D9D9D9"/><w:bottom w:val="single" w:sz="4" w:color="D9D9D9"/><w:right w:val="single" w:sz="4" w:color="D9D9D9"/><w:insideH w:val="single" w:sz="4" w:color="D9D9D9"/><w:insideV w:val="single" w:sz="4" w:color="D9D9D9"/></w:tblBorders>';
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="10560" w:type="dxa"/><w:tblLayout w:type="fixed"/>' +
    borders +
    '</w:tblPr><w:tblGrid>' +
    grid +
    '</w:tblGrid>' +
    rows +
    '</w:tbl>'
  );
}

function logoParagraphXml(logo: WordLogoPart, orgName: string): string {
  const scale = Math.min(147 / logo.width, 64 / logo.height);
  const width = Math.max(1, Math.round(logo.width * scale * 9525));
  const height = Math.max(1, Math.round(logo.height * scale * 9525));
  return (
    '<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' +
    width +
    '" cy="' +
    height +
    '"/><wp:docPr id="1" name="Organization logo" descr="' +
    escapeDocxXml(orgName) +
    '"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Organization logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
    width +
    '" cy="' +
    height +
    '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
  );
}

function documentXml(content: ReportContent, body: string, logo: WordLogoPart | null): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="' +
    WORD +
    '" xmlns:r="' +
    RELATIONSHIPS +
    '" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>' +
    (logo ? logoParagraphXml(logo, content.theme.orgName) : '') +
    body +
    wordSectionPropertiesXml(undefined, content.page) +
    '</w:body></w:document>'
  );
}

export async function renderReportDOCX({ content, fonts, logo }: PreparedReport): Promise<Blob> {
  const lists = listDefinitions(content);
  const links = new Map<string, string>();
  // Word has no per-page mark without a header part, so the DRAFT stamp the
  // standard asks for is the first line of the body; the PDF marks every page.
  const draft: ReportParagraph[] = content.draftMark
    ? [{ type: 'paragraph', runs: [{ text: 'DRAFT', bold: true }], align: 'right' }]
    : [];
  const body = [...draft, ...content.blocks]
    .map((block) =>
      block.type === 'paragraph'
        ? paragraphXml(block, content, links, lists)
        : tableXml(block, content, links, lists),
    )
    .join('');
  const embeddedFonts = embeddedWordFonts(fonts);
  const image = wordLogoPart(logo);
  const entries: DocxZipEntry[] = [
    {
      name: '[Content_Types].xml',
      bytes: new TextEncoder().encode(
        contentTypesXml(Boolean(lists.size), image?.extension ?? null),
      ),
    },
    { name: '_rels/.rels', bytes: new TextEncoder().encode(docxRootRelationshipsXml()) },
    {
      name: 'docProps/core.xml',
      bytes: new TextEncoder().encode(
        docxCorePropertiesXml(content.title, content.revision.version),
      ),
    },
    { name: 'docProps/app.xml', bytes: new TextEncoder().encode(docxAppPropertiesXml()) },
    {
      name: 'word/document.xml',
      bytes: new TextEncoder().encode(documentXml(content, body, image)),
    },
    {
      name: 'word/_rels/document.xml.rels',
      bytes: new TextEncoder().encode(
        documentRelationshipsXml(links, Boolean(lists.size), image?.fileName ?? null),
      ),
    },
    {
      name: 'word/styles.xml',
      bytes: new TextEncoder().encode(
        wordStylesXml(
          WORD,
          content.theme.fontBody,
          color(content.theme.ink),
          color(content.theme.accentInk),
        ),
      ),
    },
    { name: 'word/settings.xml', bytes: new TextEncoder().encode(docxSettingsXml(WORD)) },
    {
      name: 'word/footer1.xml',
      bytes: new TextEncoder().encode(
        wordFooterXml(WORD, content.theme.fontBody, content.revision.version),
      ),
    },
    {
      name: 'word/fontTable.xml',
      bytes: new TextEncoder().encode(wordFontTableXml(fonts, embeddedFonts)),
    },
    {
      name: 'word/_rels/fontTable.xml.rels',
      bytes: new TextEncoder().encode(wordFontRelationshipsXml(embeddedFonts)),
    },
    ...embeddedFonts.map((font) => ({ name: 'word/fonts/' + font.fileName, bytes: font.bytes })),
    ...(lists.size
      ? [
          {
            name: 'word/numbering.xml',
            bytes: new TextEncoder().encode(numberingXml(lists, fonts.family, WORD)),
          },
        ]
      : []),
    ...(image ? [{ name: 'word/media/' + image.fileName, bytes: image.bytes }] : []),
  ];
  return new Blob([new Uint8Array(zipDocxEntries(entries)).buffer], { type: DOCX_MIME });
}
