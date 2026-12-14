// @vitest-environment node
import { inflateRawSync } from 'node:zlib';
import { Document, Packer, type Paragraph, type Table } from 'docx';
import { describe, expect, it } from 'vitest';
import { buildAccountingTableElements, buildKeyValueGridTable } from './tableBuilder';
import {
  DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
  type CanonicalDocxAccountingTableBlock,
  type CanonicalDocxStyleProfile,
} from './types';

async function elementsToDocumentXml(elements: Array<Paragraph | Table>): Promise<string> {
  const doc = new Document({
    sections: [{ children: elements }],
  });
  const buf = await Packer.toBuffer(doc);
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  const entryCount = buf.readUInt16LE(eocd + 10);
  let cdOffset = buf.readUInt32LE(eocd + 16);

  for (let i = 0; i < entryCount; i += 1) {
    const compressionMethod = buf.readUInt16LE(cdOffset + 10);
    const compressedSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');
    if (name === 'word/document.xml') {
      const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const start = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const slice = buf.subarray(start, start + compressedSize);
      return (compressionMethod === 8 ? inflateRawSync(slice) : slice).toString('utf8');
    }
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return '';
}

const SAMPLE_TABLE: CanonicalDocxAccountingTableBlock = {
  kind: 'accounting_table',
  caption: '  Table A: Quarterly Budget  ',
  columnWidthRatios: [0.5, 0.25, 0.25],
  repeatHeaderOnPageBreak: true,
  columns: [
    {
      key: 'item',
      label: 'Line Item',
      align: 'left',
      format: 'text',
      cpaFirstAndTotalCurrencySymbol: false,
    },
    {
      key: 'code',
      label: 'Code',
      align: 'center',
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
  rows: [
    { kind: 'section_group', cells: ['Program Services', 'ignored', null] },
    { kind: 'data', cells: ['Kitchen Staff', '4100', 1200000], note: 'Includes Q1 overtime.' },
    { kind: 'data', cells: ['Cold Storage', '4200', null] },
    { kind: 'subtotal', cells: ['Subtotal', '', 1200000], ruleBelow: 'single' },
    { kind: 'total', cells: ['Total', '', 1200000] },
  ],
};

describe('tableBuilder', () => {
  it('returns empty array when accounting table has zero columns', () => {
    const emptyBlock: CanonicalDocxAccountingTableBlock = {
      kind: 'accounting_table',
      columnWidthRatios: [],
      columns: [],
      rows: [],
    };
    expect(
      buildAccountingTableElements(emptyBlock, DEFAULT_CANONICAL_DOCX_STYLE_PROFILE, 9360),
    ).toEqual([]);
  });

  it('builds tinted_header and minimal_rules accounting tables with notes, missing cells, and optional header repeat', async () => {
    const tintedStyle: CanonicalDocxStyleProfile = {
      ...DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
      tableStyle: 'tinted_header',
      palette: {
        ...DEFAULT_CANONICAL_DOCX_STYLE_PROFILE.palette,
        accentHex: '#1e3a5f',
      },
    };
    const tintedElements = buildAccountingTableElements(SAMPLE_TABLE, tintedStyle, 9360);
    expect(tintedElements.length).toBe(2);

    const tintedXml = await elementsToDocumentXml(tintedElements);
    expect(tintedXml).toContain('Table A: Quarterly Budget');
    expect(tintedXml).toContain('w:fill="F4F3EF"');
    expect(tintedXml).toContain('<w:tblHeader/>');
    expect(tintedXml).toContain('<w:jc w:val="center"/>');
    expect(tintedXml).toContain('Includes Q1 overtime.');
    expect(tintedXml).toContain('>Not recorded</w:t>');
    expect(tintedXml).toMatch(/<w:bottom[^>]*w:val="double"/);

    const minimalStyle: CanonicalDocxStyleProfile = {
      ...DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
      tableStyle: 'minimal_rules',
    };
    const noCaptionNoRepeat: CanonicalDocxAccountingTableBlock = {
      ...SAMPLE_TABLE,
      caption: '   ',
      repeatHeaderOnPageBreak: false,
    };
    const minimalElements = buildAccountingTableElements(noCaptionNoRepeat, minimalStyle, 9360);
    expect(minimalElements.length).toBe(1);
    const minimalXml = await elementsToDocumentXml(minimalElements);
    expect(minimalXml).not.toContain('<w:tblHeader/>');
  });

  it('builds key-value grid tables and pads trailing cells when item count is uneven', async () => {
    expect(
      buildKeyValueGridTable(
        { kind: 'key_value_grid', items: [] },
        DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
        9360,
      ),
    ).toBeNull();

    const table = buildKeyValueGridTable(
      {
        kind: 'key_value_grid',
        columns: 3,
        items: [
          { label: 'Grant ID', value: 'SCF-104' },
          { label: 'Fiscal Year', value: '2026' },
          { label: 'Status', value: 'Active' },
          { label: 'Program', value: 'Youth Pantry' },
        ],
      },
      DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
      9000,
    );

    expect(table).not.toBeNull();
    const xml = await elementsToDocumentXml(table ? [table] : []);
    expect(xml).toContain('Grant ID: ');
    expect(xml).toContain('SCF-104');
    expect(xml).toContain('Youth Pantry');
    expect(xml).toContain('<w:gridCol w:w="3000"/>');
  });
});
