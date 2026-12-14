// @vitest-environment node
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { renderCanonicalDocumentDocx } from './compiler';
import { CANONICAL_DOCX_MIME, type CanonicalDocxDocument } from './types';

async function unzipDocxXmlEntries(blob: Blob): Promise<Map<string, string>> {
  const arrayBuffer =
    typeof blob.arrayBuffer === 'function'
      ? await blob.arrayBuffer()
      : await new Response(blob).arrayBuffer();
  const buf = Buffer.from(arrayBuffer);

  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  expect(eocd).toBeGreaterThanOrEqual(0);

  const entryCount = buf.readUInt16LE(eocd + 10);
  let cdOffset = buf.readUInt32LE(eocd + 16);
  const files = new Map<string, string>();

  for (let i = 0; i < entryCount; i += 1) {
    const compressionMethod = buf.readUInt16LE(cdOffset + 10);
    const compressedSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compressedSize);
    const rawBytes = compressionMethod === 8 ? inflateRawSync(rawSlice) : rawSlice;
    if (name.endsWith('.xml') || name.endsWith('.rels')) {
      files.set(name, rawBytes.toString('utf8'));
    }
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

function makeDoc(overrides: Partial<CanonicalDocxDocument> = {}): CanonicalDocxDocument {
  return {
    schemaVersion: 1,
    archetype: 'formal_letter_loi',
    issuer: {
      displayName: 'Harbor Aid',
    },
    meta: {
      title: 'Board Resolution Packet',
      preparedDate: '2026-12-09',
      zeroFingerprint: false,
      includeVerificationSeal: true,
      draftWatermark: true,
    },
    blocks: [],
    attachments: [],
    workspaceDiagnostics: {
      blockedLabels: [],
      unrecordedFields: [],
      warnings: [],
    },
    ...overrides,
  };
}

describe('compiler', () => {
  it('supports A4 page dimensions, draft watermarks, verification seal footer, and empty blocks fallback', async () => {
    const doc = makeDoc();
    const blob = await renderCanonicalDocumentDocx(doc, {
      pageSize: 'a4',
      letterheadLayout: {
        logoAlignment: 'none',
        logoMaxWidthPt: 120,
        logoMaxHeightPt: 48,
        showFirstPageRule: true,
        runningHeaderOnSubsequentPages: true,
        pageNumberStyle: 'numeric_only',
      },
    });

    expect(blob.type).toBe(CANONICAL_DOCX_MIME);
    const xmlFiles = await unzipDocxXmlEntries(blob);
    const documentXml = xmlFiles.get('word/document.xml') ?? '';
    const coreXml = xmlFiles.get('docProps/core.xml') ?? '';

    expect(documentXml).toMatch(/<w:pgSz[^>]*w:w="11906"[^>]*w:h="16838"/);
    expect(coreXml).toContain('<dc:creator>Mind Light</dc:creator>');

    const headers = [...xmlFiles.entries()]
      .filter(([name]) => /^word\/header\d+\.xml$/.test(name))
      .map(([, xml]) => xml);
    expect(headers.some((xml) => xml.includes('[DRAFT]'))).toBe(true);
    expect(
      headers.some((xml) => xml.includes('Harbor Aid  |  Board Resolution Packet  |  DRAFT')),
    ).toBe(true);

    const footers = [...xmlFiles.entries()]
      .filter(([name]) => /^word\/footer\d+\.xml$/.test(name))
      .map(([, xml]) => xml);
    expect(footers.some((xml) => xml.includes('Verified by Mind Light  |  '))).toBe(true);
    expect(footers.some((xml) => xml.includes('PAGE'))).toBe(true);
    expect(footers.every((xml) => !xml.includes('NUMPAGES'))).toBe(true);
  });

  it('omits titlePage when running header, first-page rule, and omit_first_page are all inactive', async () => {
    const doc = makeDoc({
      issuer: { displayName: '   ' },
      meta: {
        title: 'Clean Notice',
        preparedDate: '2026-12-09',
        zeroFingerprint: true,
        includeVerificationSeal: false,
        draftWatermark: false,
      },
    });

    const blob = await renderCanonicalDocumentDocx(doc, {
      letterheadLayout: {
        logoAlignment: 'right',
        logoMaxWidthPt: 100,
        logoMaxHeightPt: 40,
        showFirstPageRule: false,
        runningHeaderOnSubsequentPages: false,
        pageNumberStyle: 'none',
      },
    });

    const xmlFiles = await unzipDocxXmlEntries(blob);
    const documentXml = xmlFiles.get('word/document.xml') ?? '';
    const coreXml = xmlFiles.get('docProps/core.xml') ?? '';

    expect(documentXml).not.toContain('<w:titlePg/>');
    expect(coreXml).toContain('<dc:creator>Organization</dc:creator>');

    const headers = [...xmlFiles.entries()]
      .filter(([name]) => /^word\/header\d+\.xml$/.test(name))
      .map(([, xml]) => xml);
    expect(headers.length).toBe(1);
    expect(headers[0]).toContain('>Organization</w:t>');

    const footers = [...xmlFiles.entries()]
      .filter(([name]) => /^word\/footer\d+\.xml$/.test(name))
      .map(([, xml]) => xml);
    expect(footers.length).toBe(1);
    expect(footers[0]).not.toContain('PAGE');
  });
});
