import Papa from 'papaparse';
import {
  GENESIS_MAX_COLUMNS,
  GENESIS_MAX_SHEET_BYTES,
  GENESIS_MAX_SHEET_ROWS,
  type SheetColumn,
  type SheetPreview,
} from './genesisTypes';
import { inferSheetColumn } from './columnInference';

export type ReadSheetFailureReason = 'empty' | 'too_large' | 'unreadable' | 'unsupported';

export type ReadSheetColumnsResult =
  | {
      ok: true;
      preview: SheetPreview;
      totalColumnCount: number;
      columnsTruncated: boolean;
      rowsTruncated: boolean;
    }
  | {
      ok: false;
      reason: ReadSheetFailureReason;
    };

const HEADER_SCAN_LIMIT = 8;

function isExcelFile(file: Pick<File, 'name' | 'type'>): boolean {
  const lowerName = (file.name ?? '').trim().toLowerCase();
  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) return true;
  const lowerType = (file.type ?? '').split(';')[0].trim().toLowerCase();
  return (
    lowerType === 'application/vnd.ms-excel' ||
    lowerType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

function isCsvFile(file: Pick<File, 'name' | 'type'>): boolean {
  const lowerName = (file.name ?? '').trim().toLowerCase();
  if (lowerName.endsWith('.csv')) return true;
  const lowerType = (file.type ?? '').split(';')[0].trim().toLowerCase();
  return lowerType === 'text/csv' || lowerType === 'application/csv';
}

function countNonEmptyCells(row: readonly unknown[]): number {
  let count = 0;
  for (const cell of row) {
    if (String(cell ?? '').trim().length > 0) count += 1;
  }
  return count;
}

function findHeaderStartIndex(rows: readonly (readonly unknown[])[]): number {
  if (rows.length === 0 || countNonEmptyCells(rows[0]) >= 2) return 0;
  const limit = Math.min(rows.length, HEADER_SCAN_LIMIT);
  for (let idx = 1; idx < limit; idx += 1) {
    if (countNonEmptyCells(rows[idx]) >= 2) return idx;
  }
  return 0;
}

function deduplicateHeaders(rawHeaders: readonly string[]): string[] {
  const counts = new Map<string, number>();
  return rawHeaders.map((raw) => {
    const base = raw.trim();
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base} (${seen + 1})`;
  });
}

function readFileArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
    reader.readAsArrayBuffer(file);
  });
}

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
    reader.readAsText(file);
  });
}

function buildResultFromMatrix(
  fileName: string,
  sheetName: string,
  rawRows: readonly (readonly unknown[])[],
): ReadSheetColumnsResult {
  const nonEmptyRows = rawRows.filter((row) => Array.isArray(row) && countNonEmptyCells(row) > 0);
  if (nonEmptyRows.length === 0) {
    return { ok: false, reason: 'empty' };
  }

  const headerIdx = findHeaderStartIndex(nonEmptyRows);
  const headerRow = nonEmptyRows[headerIdx] ?? [];
  const nonEmptyHeaderEntries: { colIndex: number; text: string }[] = [];
  for (let colIdx = 0; colIdx < headerRow.length; colIdx += 1) {
    const text = String(headerRow[colIdx] ?? '').trim();
    if (text.length > 0) {
      nonEmptyHeaderEntries.push({ colIndex: colIdx, text });
    }
  }

  if (nonEmptyHeaderEntries.length === 0) {
    return { ok: false, reason: 'empty' };
  }

  const totalColumnCount = nonEmptyHeaderEntries.length;
  const columnsTruncated = totalColumnCount > GENESIS_MAX_COLUMNS;
  const cappedHeaders = nonEmptyHeaderEntries.slice(0, GENESIS_MAX_COLUMNS);
  const uniqueNames = deduplicateHeaders(cappedHeaders.map((entry) => entry.text));

  const allDataRows = nonEmptyRows.slice(headerIdx + 1);
  const rowsTruncated = allDataRows.length > GENESIS_MAX_SHEET_ROWS;
  const cappedDataRows = allDataRows.slice(0, GENESIS_MAX_SHEET_ROWS);

  const columns: SheetColumn[] = cappedHeaders.map((entry, idx) => {
    const values = cappedDataRows.map((row) => String(row[entry.colIndex] ?? '').trim());
    return inferSheetColumn(uniqueNames[idx], values);
  });

  return {
    ok: true,
    preview: {
      fileName,
      sheetName,
      rowCount: cappedDataRows.length,
      columns,
    },
    totalColumnCount,
    columnsTruncated,
    rowsTruncated,
  };
}

async function parseExcelFile(file: File): Promise<ReadSheetColumnsResult> {
  const buffer = await readFileArrayBuffer(file);
  // eslint-disable-next-line no-restricted-syntax -- Lazy-load SheetJS only when an Excel workbook is selected.
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'array', raw: false });

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false,
    });
    const nonEmpty = rawRows.filter((row) => Array.isArray(row) && countNonEmptyCells(row) > 0);
    if (nonEmpty.length === 0) continue;
    return buildResultFromMatrix(file.name, sheetName, nonEmpty);
  }

  return { ok: false, reason: 'empty' };
}

async function parseCsvFile(file: File): Promise<ReadSheetColumnsResult> {
  const text = await readFileText(file);
  if (!text.trim()) {
    return { ok: false, reason: 'empty' };
  }
  const parsed = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: true,
  });
  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    return { ok: false, reason: 'unreadable' };
  }
  const baseName = file.name.replace(/\.csv$/i, '') || 'Sheet1';
  return buildResultFromMatrix(file.name, baseName, parsed.data);
}

/**
 * Reads an Excel (.xlsx/.xls) or CSV file in the browser only.
 * Cell values never leave the browser; only column headers, inferred types,
 * and local choice options are returned.
 */
export async function readSheetColumns(file: File): Promise<ReadSheetColumnsResult> {
  if (file.size > GENESIS_MAX_SHEET_BYTES) {
    return { ok: false, reason: 'too_large' };
  }
  const excel = isExcelFile(file);
  const csv = isCsvFile(file);
  if (!excel && !csv) {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    return excel ? await parseExcelFile(file) : await parseCsvFile(file);
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
