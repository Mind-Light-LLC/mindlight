import * as XLSX from 'xlsx';
import { readCheapText } from '../upload/readCheapText';
import type { OfficePreviewKind } from './fileMimeIcons';

/** Preview table cap per sheet; hidden row count is stated in the footer. */
export const MAX_PREVIEW_ROWS = 200;
export const MAX_PREVIEW_COLS = 40;
const MAX_PREVIEW_TEXT_CHARS = 50_000;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_FILE_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;
const MAX_EOCD_SEARCH = 66 * 1024;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

export interface ParsedSheetPreview {
  name: string;
  rows: string[][];
  totalRows: number;
  totalCols: number;
}

export type ParsedOfficePreview =
  | { mode: 'spreadsheet'; sheets: ParsedSheetPreview[] }
  | { mode: 'text'; text: string; truncated: boolean };

export async function parseOfficePreviewBytes(
  bytes: Uint8Array,
  kind: OfficePreviewKind,
  fileName: string,
  mimeType: string | null,
): Promise<ParsedOfficePreview | null> {
  if (bytes.byteLength === 0) return null;

  if (kind === 'spreadsheet') {
    return parseSpreadsheetBytes(bytes, fileName, mimeType);
  }
  if (kind === 'docx') {
    const docxText = await extractDocxText(bytes);
    if (!docxText) return null;
    const truncated = docxText.length > MAX_PREVIEW_TEXT_CHARS;
    return {
      mode: 'text',
      text: truncated ? docxText.slice(0, MAX_PREVIEW_TEXT_CHARS) : docxText,
      truncated,
    };
  }
  return parsePlainTextBytes(bytes, fileName, mimeType);
}

function parseSpreadsheetBytes(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string | null,
): ParsedOfficePreview | null {
  try {
    const isDelimitedText =
      /\.(csv|tsv)$/i.test(fileName) ||
      (mimeType ?? '').toLowerCase().includes('csv') ||
      (mimeType ?? '').toLowerCase().includes('tab-separated');

    const workbook = isDelimitedText
      ? XLSX.read(new TextDecoder('utf-8').decode(bytes), { type: 'string' })
      : XLSX.read(bytes, { type: 'array' });

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) return null;

    const sheets: ParsedSheetPreview[] = workbook.SheetNames.map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const rawRows = sheet
        ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: false })
        : [];
      const normalized = rawRows.map((row) =>
        Array.isArray(row) ? row.map((cell) => (cell == null ? '' : String(cell))) : [],
      );
      const totalRows = normalized.length;
      const totalCols = normalized.reduce((max, row) => Math.max(max, row.length), 0);
      const colCount = Math.min(totalCols, MAX_PREVIEW_COLS);
      const boundedRows = normalized.slice(0, MAX_PREVIEW_ROWS).map((row) => {
        const padded: string[] = [];
        for (let c = 0; c < colCount; c += 1) {
          padded.push(row[c] ?? '');
        }
        return padded;
      });
      return { name: sheetName, rows: boundedRows, totalRows, totalCols };
    });

    return { mode: 'spreadsheet', sheets };
  } catch {
    return null;
  }
}

async function parsePlainTextBytes(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string | null,
): Promise<ParsedOfficePreview | null> {
  try {
    if (bytes.byteLength <= 4000) {
      const copy = new Uint8Array(bytes);
      const cheap = await readCheapText(
        new File([copy], fileName, { type: mimeType || 'text/plain' }),
      );
      if (cheap !== null) {
        return { mode: 'text', text: cheap, truncated: false };
      }
    }
    const decoded = new TextDecoder('utf-8').decode(bytes);
    const truncated = decoded.length > MAX_PREVIEW_TEXT_CHARS;
    return {
      mode: 'text',
      text: truncated ? decoded.slice(0, MAX_PREVIEW_TEXT_CHARS) : decoded,
      truncated,
    };
  } catch {
    return null;
  }
}

interface ZipEntryMeta {
  name: string;
  localHeaderOffset: number;
  compressedSize: number;
  method: number;
}

async function extractDocxText(bytes: Uint8Array): Promise<string | null> {
  const entry = findZipEntry(bytes, 'word/document.xml');
  if (!entry) return null;
  const xml = await inflateZipEntryText(bytes, entry);
  if (!xml) return null;
  const text = decodeXmlEntities(
    xml
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:br\b[^>]*\/>/g, '\n')
      .replace(/<\/w:tc>/g, '\t')
      .replace(/<\/w:(?:p|tr)>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/ +/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > 0 ? text : null;
}

function findZipEntry(bytes: Uint8Array, targetName: string): ZipEntryMeta | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const floor = Math.max(0, bytes.byteLength - MAX_EOCD_SEARCH);
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= floor; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;

  const entryCount = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();

  for (let i = 0; i < entryCount; i += 1) {
    if (cursor + 46 > bytes.byteLength) break;
    if (view.getUint32(cursor, true) !== CENTRAL_FILE_SIGNATURE) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const nameStart = cursor + 46;
    if (nameStart + nameLen > bytes.byteLength) break;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    if (name === targetName) {
      return { name, localHeaderOffset, compressedSize, method };
    }
    cursor = nameStart + nameLen + extraLen + commentLen;
  }
  return null;
}

async function inflateZipEntryText(bytes: Uint8Array, entry: ZipEntryMeta): Promise<string | null> {
  const start = entry.localHeaderOffset;
  if (start < 0 || start + 30 > bytes.byteLength) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(start, true) !== LOCAL_FILE_SIGNATURE) return null;
  const nameLen = view.getUint16(start + 26, true);
  const extraLen = view.getUint16(start + 28, true);
  const dataStart = start + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.byteLength || entry.compressedSize <= 0) return null;

  const raw = bytes.subarray(dataStart, dataEnd);
  if (entry.method === METHOD_STORED) {
    return new TextDecoder('utf-8').decode(raw);
  }
  if (entry.method !== METHOD_DEFLATE || typeof DecompressionStream === 'undefined') {
    return null;
  }
  try {
    const copy = new Uint8Array(raw);
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const writeDone = writer.write(copy).then(() => writer.close());
    const reader = ds.readable.getReader();
    const decoder = new TextDecoder('utf-8');
    let out = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      out += decoder.decode(value, { stream: true });
    }
    out += decoder.decode();
    await writeDone;
    return out;
  } catch {
    return null;
  }
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&amp;/g, '&');
}
