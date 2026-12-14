import type { ReportFontStyle } from '../reportAssets';
import { escapeDocxXml } from './docxPackage';
import type { ReportFonts } from './prepare';

type WordFontTag = 'embedRegular' | 'embedBold' | 'embedItalic' | 'embedBoldItalic';

interface FontSpec {
  tag: WordFontTag;
  style: ReportFontStyle;
  fileName: string;
  key: string;
}

export interface EmbeddedWordFont {
  relationshipId: string;
  fileName: string;
  key: string;
  tag: WordFontTag;
  bytes: Uint8Array;
}

const SPECS: readonly FontSpec[] = [
  {
    tag: 'embedRegular',
    style: 'normal',
    fileName: 'LiberationSans-Regular.odttf',
    key: '{B9DCEB9A-BB52-4DD4-BE7B-B37C8A32BB21}',
  },
  {
    tag: 'embedBold',
    style: 'bold',
    fileName: 'LiberationSans-Bold.odttf',
    key: '{0D1CC056-A5CB-4F0F-9236-4F0D41EEC5B7}',
  },
  {
    tag: 'embedItalic',
    style: 'italic',
    fileName: 'LiberationSans-Italic.odttf',
    key: '{F6E72C4D-3E43-4A94-875F-1C69B905AD11}',
  },
  {
    tag: 'embedBoldItalic',
    style: 'bolditalic',
    fileName: 'LiberationSans-BoldItalic.odttf',
    key: '{CB8E4A71-4B11-4A6F-B6E0-C410D3E3ED4B}',
  },
];

function fontKeyBytes(key: string): Uint8Array {
  const hex = key.replace(/[{}-]/g, '');
  const bytes = new Uint8Array(16);
  for (let index = 0; index < bytes.length; index += 1)
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  return bytes.reverse();
}

function obfuscateFont(bytes: Uint8Array, key: string): Uint8Array {
  const output = bytes.slice();
  const mask = fontKeyBytes(key);
  for (let index = 0; index < Math.min(32, output.length); index += 1)
    output[index] = (output[index] ?? 0) ^ (mask[index % mask.length] ?? 0);
  return output;
}

export function embeddedWordFonts(fonts: ReportFonts): EmbeddedWordFont[] {
  return SPECS.map((spec, index) => ({
    relationshipId: 'rId' + (index + 1),
    fileName: spec.fileName,
    key: spec.key,
    tag: spec.tag,
    bytes: obfuscateFont(fonts.faces[spec.style].bytes, spec.key),
  }));
}

export function wordFontTableXml(fonts: ReportFonts, entries: readonly EmbeddedWordFont[]): string {
  const embedding = entries
    .map(
      (entry) =>
        '<w:' + entry.tag + ' r:id="' + entry.relationshipId + '" w:fontKey="' + entry.key + '"/>',
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<w:font w:name="' +
    escapeDocxXml(fonts.family) +
    '"><w:family w:val="swiss"/><w:pitch w:val="variable"/>' +
    embedding +
    '</w:font></w:fonts>'
  );
}

export function wordFontRelationshipsXml(entries: readonly EmbeddedWordFont[]): string {
  const relationships = entries
    .map(
      (entry) =>
        '<Relationship Id="' +
        entry.relationshipId +
        '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/' +
        entry.fileName +
        '"/>',
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    relationships +
    '</Relationships>'
  );
}

export function wordStylesXml(
  wordNamespace: string,
  fontFamily: string,
  ink: string,
  accent: string,
): string {
  const font = escapeDocxXml(fontFamily);
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="' +
    wordNamespace +
    '"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' +
    font +
    '" w:hAnsi="' +
    font +
    '"/><w:color w:val="' +
    ink +
    '"/><w:sz w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:color w:val="' +
    accent +
    '"/><w:sz w:val="42"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:color w:val="' +
    accent +
    '"/><w:sz w:val="28"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:color w:val="' +
    accent +
    '"/><w:sz w:val="28"/></w:rPr></w:style></w:styles>'
  );
}

export function wordFooterXml(wordNamespace: string, fontFamily: string, revision: number): string {
  const font = escapeDocxXml(fontFamily);
  const field = (name: string) =>
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ' +
    name +
    ' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:ftr xmlns:w="' +
    wordNamespace +
    '"><w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="' +
    font +
    '" w:hAnsi="' +
    font +
    '"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">Revision ' +
    revision +
    '   |   Page </w:t></w:r>' +
    field('PAGE') +
    '<w:r><w:t xml:space="preserve"> of </w:t></w:r>' +
    field('NUMPAGES') +
    '</w:p></w:ftr>'
  );
}
