// @vitest-environment node
import { inflateRawSync } from 'node:zlib';
import { AlignmentType, Document, Packer, type Paragraph, type Table } from 'docx';
import { describe, expect, it } from 'vitest';
import { compileCanonicalDocxBlock, mapParagraphAlign } from './blockCompiler';
import { DEFAULT_CANONICAL_DOCX_STYLE_PROFILE, type CanonicalDocxBlock } from './types';

async function blocksToDocumentXml(blocks: CanonicalDocxBlock[]): Promise<string> {
  const children: Array<Paragraph | Table> = [];
  for (const block of blocks) {
    children.push(...compileCanonicalDocxBlock(block, DEFAULT_CANONICAL_DOCX_STYLE_PROFILE, 9360));
  }
  const doc = new Document({ sections: [{ children }] });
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
    const localHeaderOffset = buf.readUInt16LE(cdOffset + 42);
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

describe('blockCompiler', () => {
  it('maps paragraph alignments to OOXML AlignmentType constants', () => {
    expect(mapParagraphAlign('left')).toBe(AlignmentType.LEFT);
    expect(mapParagraphAlign('right')).toBe(AlignmentType.RIGHT);
    expect(mapParagraphAlign('center')).toBe(AlignmentType.CENTER);
    expect(mapParagraphAlign('justify')).toBe(AlignmentType.JUSTIFIED);
    expect(mapParagraphAlign('none')).toBe(AlignmentType.LEFT);
    expect(mapParagraphAlign(undefined)).toBe(AlignmentType.LEFT);
  });

  it('compiles cover, letter_salutation, section_heading, and rich paragraph blocks', async () => {
    const xml = await blocksToDocumentXml([
      {
        kind: 'cover',
        eyebrow: '  annual filing ',
        title: 'Community Nutrition Report',
        subtitle: 'Fiscal Year 2026',
        preparedFor: 'Sierra Foundation',
        preparedDate: '2026-12-09',
      },
      {
        kind: 'cover',
        title: 'Minimal Cover',
      },
      {
        kind: 'letter_salutation',
        dateLine: 'December 9, 2026',
        recipientLines: ['Elena Vance', 'Sierra Foundation'],
        subjectLine: 'Subject: Grant Renewal',
        salutation: 'Dear Ms. Vance:',
      },
      {
        kind: 'letter_salutation',
        dateLine: 'December 10, 2026',
        recipientLines: [],
        subjectLine: 'Youth Pantry Update',
        salutation: 'Dear Trustees:',
      },
      {
        kind: 'section_heading',
        level: 1,
        numberLabel: '1',
        title: 'Overview',
        keepWithNext: true,
      },
      {
        kind: 'section_heading',
        level: 2,
        title: 'Milestones',
        keepWithNext: true,
      },
      {
        kind: 'paragraph',
        align: 'justify',
        indentLevel: 1,
        listItem: { ordered: true, index: 2 },
        runs: [
          { text: 'Ledger account ' },
          { text: '4100-SCF', monospace: true, bold: true },
          { text: ' verified', italic: true, footnoteRef: 'a' },
        ],
      },
      {
        kind: 'paragraph',
        listItem: { ordered: false },
        runs: [{ text: 'Unordered item' }],
      },
    ]);

    expect(xml).toContain('>ANNUAL FILING</w:t>');
    expect(xml).toContain('Prepared for Sierra Foundation  |  2026-12-09');
    expect(xml).toContain('>Minimal Cover</w:t>');
    expect(xml).toContain('>Subject: Grant Renewal</w:t>');
    expect(xml).toContain('>Re: Youth Pantry Update</w:t>');
    expect(xml).toContain('>1. Overview</w:t>');
    expect(xml).toContain('>Milestones</w:t>');
    expect(xml).toContain('2. ');
    expect(xml).toContain('• ');
    expect(xml).toContain('w:ascii="Courier New"');
    expect(xml).toContain('>[a]</w:t>');
    expect(xml).toContain('w:val="superscript"');
    expect(xml).toContain('w:left="720"');
  });

  it('dispatches key_value_grid, accounting_table, signature_certification, and footnote_list blocks', () => {
    expect(
      compileCanonicalDocxBlock(
        { kind: 'key_value_grid', items: [] },
        DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
        9360,
      ),
    ).toEqual([]);

    expect(
      compileCanonicalDocxBlock(
        { kind: 'key_value_grid', items: [{ label: 'EIN', value: '94-1234567' }] },
        DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
        9360,
      ).length,
    ).toBe(1);

    expect(
      compileCanonicalDocxBlock(
        {
          kind: 'accounting_table',
          columnWidthRatios: [1],
          columns: [
            {
              key: 'col',
              label: 'Col',
              align: 'left',
              format: 'text',
              cpaFirstAndTotalCurrencySymbol: false,
            },
          ],
          rows: [{ kind: 'data', cells: ['Row'] }],
        },
        DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
        9360,
      ).length,
    ).toBe(1);

    expect(
      compileCanonicalDocxBlock(
        {
          kind: 'signature_certification',
          certificationText: 'Certified.',
          signers: [],
        },
        DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
        9360,
      ).length,
    ).toBe(1);

    expect(
      compileCanonicalDocxBlock(
        {
          kind: 'footnote_list',
          items: [{ id: '1', text: 'Note text' }],
        },
        DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
        9360,
      ).length,
    ).toBe(2);
  });
});
