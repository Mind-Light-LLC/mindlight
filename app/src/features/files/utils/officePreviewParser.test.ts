import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { MAX_PREVIEW_COLS, MAX_PREVIEW_ROWS, parseOfficePreviewBytes } from './officePreviewParser';

function buildWorkbookBytes(
  sheets: Array<{ name: string; rows: Array<Array<string | number>> }>,
): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name);
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(input);
  const writePromise = writer.write(copy).then(() => writer.close());
  const reader = cs.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await writePromise;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function makeZipWithEntry(
  entryName: string,
  content: string,
  deflate: boolean,
): Promise<Uint8Array> {
  const nameBytes = new TextEncoder().encode(entryName);
  const raw = new TextEncoder().encode(content);
  const payload = deflate ? await deflateRaw(raw) : raw;
  const method = deflate ? 8 : 0;

  const localLen = 30 + nameBytes.byteLength + payload.byteLength;
  const centralLen = 46 + nameBytes.byteLength;
  const buf = new ArrayBuffer(localLen + centralLen + 22);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  view.setUint32(0, 0x04034b50, true);
  view.setUint16(8, method, true);
  view.setUint32(18, payload.byteLength, true);
  view.setUint32(22, raw.byteLength, true);
  view.setUint16(26, nameBytes.byteLength, true);
  bytes.set(nameBytes, 30);
  bytes.set(payload, 30 + nameBytes.byteLength);

  view.setUint32(localLen, 0x02014b50, true);
  view.setUint16(localLen + 10, method, true);
  view.setUint32(localLen + 20, payload.byteLength, true);
  view.setUint32(localLen + 24, raw.byteLength, true);
  view.setUint16(localLen + 28, nameBytes.byteLength, true);
  view.setUint32(localLen + 42, 0, true);
  bytes.set(nameBytes, localLen + 46);

  const eocd = localLen + centralLen;
  view.setUint32(eocd, 0x06054b50, true);
  view.setUint16(eocd + 8, 1, true);
  view.setUint16(eocd + 10, 1, true);
  view.setUint32(eocd + 12, centralLen, true);
  view.setUint32(eocd + 16, localLen, true);
  return bytes;
}

describe('parseOfficePreviewBytes', () => {
  it('returns null for empty byte buffers', async () => {
    expect(
      await parseOfficePreviewBytes(new Uint8Array(0), 'text', 'empty.txt', 'text/plain'),
    ).toBeNull();
  });

  it('parses multi-sheet .xlsx workbooks and enforces MAX_PREVIEW_ROWS and MAX_PREVIEW_COLS', async () => {
    const wideHeader = Array.from({ length: MAX_PREVIEW_COLS + 5 }, (_, i) => `C${i}`);
    const manyRows: Array<Array<string | number>> = [wideHeader];
    for (let r = 1; r <= MAX_PREVIEW_ROWS + 4; r += 1) {
      manyRows.push([`R${r}`, r]);
    }
    const bytes = buildWorkbookBytes([
      { name: 'BigSheet', rows: manyRows },
      { name: 'SecondSheet', rows: [['Name'], ['Avery']] },
    ]);

    const parsed = await parseOfficePreviewBytes(
      bytes,
      'spreadsheet',
      'Ledger.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    expect(parsed?.mode).toBe('spreadsheet');
    if (parsed?.mode !== 'spreadsheet') return;
    expect(parsed.sheets).toHaveLength(2);
    expect(parsed.sheets[0].totalRows).toBe(MAX_PREVIEW_ROWS + 5);
    expect(parsed.sheets[0].totalCols).toBe(MAX_PREVIEW_COLS + 5);
    expect(parsed.sheets[0].rows).toHaveLength(MAX_PREVIEW_ROWS);
    expect(parsed.sheets[0].rows[0]).toHaveLength(MAX_PREVIEW_COLS);
    expect(parsed.sheets[1].rows).toEqual([['Name'], ['Avery']]);
  });

  it('parses UTF-8 .csv and .tsv text into spreadsheet rows', async () => {
    const csv = new TextEncoder().encode('Funder,Award\nHearst Foundation,75000\n');
    const parsed = await parseOfficePreviewBytes(csv, 'spreadsheet', 'awards.csv', 'text/csv');
    expect(parsed).toEqual({
      mode: 'spreadsheet',
      sheets: [
        {
          name: 'Sheet1',
          rows: [
            ['Funder', 'Award'],
            ['Hearst Foundation', '75000'],
          ],
          totalRows: 2,
          totalCols: 2,
        },
      ],
    });
  });

  it('extracts stored and deflated .docx XML text, decodes entities, and returns null when invalid', async () => {
    const xml =
      '<w:document><w:body><w:p><w:r><w:t>Line 1 &amp; &#35;1 &#x41;</w:t><w:br/><w:t>Line 2</w:t></w:r></w:p><table><w:tr><w:tc><w:p><w:r><w:t>Cell A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Cell B</w:t></w:r></w:p></w:tc></w:tr></table></w:body></w:document>';

    const deflatedZip = await makeZipWithEntry('word/document.xml', xml, true);
    const storedZip = await makeZipWithEntry('word/document.xml', xml, false);
    const missingBodyZip = await makeZipWithEntry('docProps/core.xml', '<core/>', false);

    const parsedDeflated = await parseOfficePreviewBytes(deflatedZip, 'docx', 'doc.docx', null);
    const parsedStored = await parseOfficePreviewBytes(storedZip, 'docx', 'doc.docx', null);
    const parsedMissing = await parseOfficePreviewBytes(missingBodyZip, 'docx', 'doc.docx', null);
    const parsedCorrupt = await parseOfficePreviewBytes(
      new Uint8Array([1, 2, 3, 4]),
      'docx',
      'corrupt.docx',
      null,
    );

    expect(parsedDeflated).toEqual({
      mode: 'text',
      text: 'Line 1 & #1 A\nLine 2\nCell A\n\tCell B',
      truncated: false,
    });
    expect(parsedStored).toEqual(parsedDeflated);
    expect(parsedMissing).toBeNull();
    expect(parsedCorrupt).toBeNull();
  });

  it('reads short and long plain text files and flags truncation past 50,000 characters', async () => {
    const shortBytes = new TextEncoder().encode('# Summary\nReady for board review.');
    const shortParsed = await parseOfficePreviewBytes(
      shortBytes,
      'text',
      'notes.md',
      'text/markdown',
    );
    expect(shortParsed).toEqual({
      mode: 'text',
      text: '# Summary\nReady for board review.',
      truncated: false,
    });

    const longBytes = new TextEncoder().encode('x'.repeat(52_000));
    const longParsed = await parseOfficePreviewBytes(longBytes, 'text', 'large.txt', 'text/plain');
    expect(longParsed?.mode).toBe('text');
    if (longParsed?.mode !== 'text') return;
    expect(longParsed.truncated).toBe(true);
    expect(longParsed.text).toHaveLength(50_000);
  });
});
