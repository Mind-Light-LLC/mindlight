// @vitest-environment node
import { inflateRawSync } from 'node:zlib';
import { Document, Packer, type Paragraph } from 'docx';
import { describe, expect, it } from 'vitest';
import { compileFootnoteListBlock, compileSignatureBlock } from './closingBlocks';
import { DEFAULT_CANONICAL_DOCX_STYLE_PROFILE } from './types';

async function paragraphsToDocumentXml(paragraphs: Paragraph[]): Promise<string> {
  const doc = new Document({
    sections: [{ children: paragraphs }],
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

describe('closingBlocks', () => {
  it('compiles signature certification blocks with heading, signers, date lines, and blank signer fallback', async () => {
    const paragraphs = compileSignatureBlock(
      {
        kind: 'signature_certification',
        heading: '  Officer Certification ',
        certificationText: 'I certify that these expenditure records are complete.',
        signers: [
          { name: 'Maya Lin', title: 'Executive Director', dateLabel: 'Signed Date' },
          { name: '   ', title: '   ' },
        ],
      },
      DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
    );

    expect(paragraphs.length).toBe(4);
    const xml = await paragraphsToDocumentXml(paragraphs);
    expect(xml).toContain('Officer Certification');
    expect(xml).toContain('I certify that these expenditure records are complete.');
    expect(xml).toContain('Maya Lin, Executive Director     Signed Date: ____________');
    expect(xml).toContain('>Authorized Representative</w:t>');
    expect(xml).toContain('<w:keepNext/>');
  });

  it('compiles signature block without heading or signers', async () => {
    const paragraphs = compileSignatureBlock(
      {
        kind: 'signature_certification',
        heading: '   ',
        certificationText: 'Prepared from governed ledger records.',
        signers: [],
      },
      DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
    );

    expect(paragraphs.length).toBe(1);
    const xml = await paragraphsToDocumentXml(paragraphs);
    expect(xml).toContain('Prepared from governed ledger records.');
    expect(xml).not.toContain('<w:keepNext/>');
  });

  it('returns empty array for empty footnote list and renders custom or default heading with accent border', async () => {
    expect(
      compileFootnoteListBlock(
        { kind: 'footnote_list', items: [] },
        DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
      ),
    ).toEqual([]);

    const withAccent = {
      ...DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
      palette: { ...DEFAULT_CANONICAL_DOCX_STYLE_PROFILE.palette, accentHex: '#1e3a5f' },
    };

    const paragraphs = compileFootnoteListBlock(
      {
        kind: 'footnote_list',
        heading: null,
        items: [
          { id: 'fn-1', label: '1', text: 'Restricted fund ledger account 4100.' },
          { id: 'fn-2', label: '  ', text: 'Board resolution dated March 2026.' },
        ],
      },
      withAccent,
    );

    expect(paragraphs.length).toBe(3);
    const xml = await paragraphsToDocumentXml(paragraphs);
    expect(xml).toContain('>Notes</w:t>');
    expect(xml).toContain('[1] ');
    expect(xml).toContain('[fn-2] ');
    expect(xml).toContain('1E3A5F');
  });
});
