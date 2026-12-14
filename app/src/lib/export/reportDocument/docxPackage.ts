import type { ReportTable } from './types';
import type { PreparedReport } from './prepare';

export interface DocxZipEntry {
  name: string;
  bytes: Uint8Array;
}

export interface ListDefinition {
  id: string;
  kind: 'ordered' | 'bullet';
  start: number;
  level: number;
  numId: number;
  abstractId: number;
}

export interface WordLogoPart {
  fileName: string;
  extension: 'png' | 'jpeg';
  bytes: Uint8Array;
  width: number;
  height: number;
}

const RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELATIONSHIPS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const MAX_WORD_TABLE_BODY_ROWS = 20;

export function escapeDocxXml(value: string): string {
  return [...value]
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code === 9 || code === 10 || code === 13 || code >= 32;
    })
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function contentTypesXml(
  hasNumbering: boolean,
  logoExtension: 'png' | 'jpeg' | null,
): string {
  const number = hasNumbering
    ? '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
    : '';
  const image = logoExtension
    ? '<Default Extension="' +
      logoExtension +
      '" ContentType="' +
      (logoExtension === 'png' ? 'image/png' : 'image/jpeg') +
      '"/>'
    : '';
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/>' +
    image +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>' +
    number +
    '</Types>'
  );
}

export function docxCorePropertiesXml(title: string, revision: number): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' +
    escapeDocxXml(title) +
    '</dc:title><dc:subject>Saved report revision ' +
    revision +
    '</dc:subject><dc:creator>Mind Light</dc:creator><cp:revision>' +
    revision +
    '</cp:revision></cp:coreProperties>'
  );
}

export function docxRootRelationshipsXml(): string {
  const relationship = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' +
    relationship +
    '/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="' +
    relationship +
    '/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="' +
    relationship +
    '/extended-properties" Target="docProps/app.xml"/></Relationships>'
  );
}

export function docxAppPropertiesXml(): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Mind Light</Application></Properties>'
  );
}

export function docxSettingsXml(wordNamespace: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:settings xmlns:w="' +
    wordNamespace +
    '"><w:zoom w:percent="100"/></w:settings>'
  );
}

export function paginateWordTable(table: ReportTable): ReportTable[] {
  const header = table.rows[0]?.header ? table.rows[0] : null;
  const bodyRows = header ? table.rows.slice(1) : table.rows;
  if (bodyRows.length <= MAX_WORD_TABLE_BODY_ROWS) return [table];
  return Array.from(
    { length: Math.ceil(bodyRows.length / MAX_WORD_TABLE_BODY_ROWS) },
    (_, index) => ({
      ...table,
      rows: [
        ...(header ? [header] : []),
        ...bodyRows.slice(index * MAX_WORD_TABLE_BODY_ROWS, (index + 1) * MAX_WORD_TABLE_BODY_ROWS),
      ],
    }),
  );
}

/** Page sizes in twips: Letter 8.5 by 11 in, A4 210 by 297 mm. */
const WORD_PAGES = {
  letter: '<w:pgSz w:w="12240" w:h="15840"/>',
  a4: '<w:pgSz w:w="11906" w:h="16838"/>',
} as const;

export function wordSectionPropertiesXml(
  type?: 'nextPage',
  page: keyof typeof WORD_PAGES = 'letter',
): string {
  return (
    '<w:sectPr>' +
    (type ? '<w:type w:val="' + type + '"/>' : '') +
    '<w:footerReference w:type="default" r:id="rIdFooter"/>' +
    WORD_PAGES[page] +
    '<w:pgMar w:top="840" w:right="840" w:bottom="960" w:left="840" w:footer="420"/></w:sectPr>'
  );
}

export function wordTablePageBreakXml(): string {
  return '<w:p><w:pPr>' + wordSectionPropertiesXml('nextPage') + '</w:pPr><w:r><w:t/></w:r></w:p>';
}

export function wordLogoPart(logo: PreparedReport['logo']): WordLogoPart | null {
  if (!logo) return null;
  const extension = logo.mime === 'image/png' ? 'png' : 'jpeg';
  return {
    fileName: 'organization-logo.' + extension,
    extension,
    bytes: logo.bytes,
    width: logo.width,
    height: logo.height,
  };
}

export function numberingXml(
  lists: Map<string, ListDefinition>,
  font: string,
  wordNamespace: string,
): string {
  const definitions = [...lists.values()]
    .map((list) => {
      const levels = Array.from({ length: 6 }, (_, level) => {
        const bullet = list.kind === 'bullet';
        return (
          '<w:lvl w:ilvl="' +
          level +
          '"><w:start w:val="' +
          (level === list.level ? list.start : 1) +
          '"/><w:numFmt w:val="' +
          (bullet ? 'bullet' : 'decimal') +
          '"/><w:lvlText w:val="' +
          (bullet ? '•' : '%' + (level + 1) + '.') +
          '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="' +
          (level + 1) * 720 +
          '" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="' +
          escapeDocxXml(font) +
          '" w:hAnsi="' +
          escapeDocxXml(font) +
          '"/></w:rPr></w:lvl>'
        );
      }).join('');
      return (
        '<w:abstractNum w:abstractNumId="' +
        list.abstractId +
        '"><w:multiLevelType w:val="multilevel"/>' +
        levels +
        '</w:abstractNum><w:num w:numId="' +
        list.numId +
        '"><w:abstractNumId w:val="' +
        list.abstractId +
        '"/></w:num>'
      );
    })
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:numbering xmlns:w="' +
    wordNamespace +
    '">' +
    definitions +
    '</w:numbering>'
  );
}

export function documentRelationshipsXml(
  links: Map<string, string>,
  hasNumbering: boolean,
  logoFileName: string | null,
): string {
  const relations = [
    '<Relationship Id="rIdStyles" Type="' + RELATIONSHIPS + '/styles" Target="styles.xml"/>',
    '<Relationship Id="rIdSettings" Type="' + RELATIONSHIPS + '/settings" Target="settings.xml"/>',
    '<Relationship Id="rIdFontTable" Type="' +
      RELATIONSHIPS +
      '/fontTable" Target="fontTable.xml"/>',
    '<Relationship Id="rIdFooter" Type="' + RELATIONSHIPS + '/footer" Target="footer1.xml"/>',
    hasNumbering
      ? '<Relationship Id="rIdNumbering" Type="' +
        RELATIONSHIPS +
        '/numbering" Target="numbering.xml"/>'
      : '',
    logoFileName
      ? '<Relationship Id="rIdLogo" Type="' +
        RELATIONSHIPS +
        '/image" Target="media/' +
        logoFileName +
        '"/>'
      : '',
    ...[...links.entries()].map(
      ([target, id]) =>
        '<Relationship Id="' +
        id +
        '" Type="' +
        RELATIONSHIPS +
        '/hyperlink" Target="' +
        escapeDocxXml(target) +
        '" TargetMode="External"/>',
    ),
  ]
    .filter(Boolean)
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="' +
    PACKAGE_RELATIONSHIPS +
    '">' +
    relations +
    '</Relationships>'
  );
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function put16(bytes: Uint8Array, at: number, value: number): void {
  bytes[at] = value & 0xff;
  bytes[at + 1] = (value >>> 8) & 0xff;
}

function put32(bytes: Uint8Array, at: number, value: number): void {
  put16(bytes, at, value & 0xffff);
  put16(bytes, at + 2, value >>> 16);
}

function concatenate(parts: readonly Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    output.set(part, at);
    at += part.length;
  }
  return output;
}

export function zipDocxEntries(entries: readonly DocxZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const checksum = crc32(entry.bytes);
    const local = new Uint8Array(30 + name.length + entry.bytes.length);
    put32(local, 0, 0x04034b50);
    put16(local, 4, 10);
    put16(local, 6, 0x0800);
    put16(local, 8, 0);
    put32(local, 14, checksum);
    put32(local, 18, entry.bytes.length);
    put32(local, 22, entry.bytes.length);
    put16(local, 26, name.length);
    local.set(name, 30);
    local.set(entry.bytes, 30 + name.length);
    locals.push(local);
    const header = new Uint8Array(46 + name.length);
    put32(header, 0, 0x02014b50);
    put16(header, 4, 20);
    put16(header, 6, 10);
    put16(header, 8, 0x0800);
    put16(header, 10, 0);
    put32(header, 16, checksum);
    put32(header, 20, entry.bytes.length);
    put32(header, 24, entry.bytes.length);
    put16(header, 28, name.length);
    put32(header, 42, offset);
    header.set(name, 46);
    central.push(header);
    offset += local.length;
  }
  const centralSize = central.reduce((total, part) => total + part.length, 0);
  const end = new Uint8Array(22);
  put32(end, 0, 0x06054b50);
  put16(end, 8, entries.length);
  put16(end, 10, entries.length);
  put32(end, 12, centralSize);
  put32(end, 16, offset);
  return concatenate([...locals, ...central, end]);
}
