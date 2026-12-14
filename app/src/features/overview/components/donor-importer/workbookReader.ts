import type { CellObject } from 'xlsx';

export const SPREADSHEET_UPLOAD_ACCEPT =
  '.csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.tsv,.ods,text/tab-separated-values,application/vnd.oasis.opendocument.spreadsheet';

export interface ParsedWorkbookCell {
  cellRef: string;
  rowNumber: number;
  colIndex: number;
  value: string;
  rawValue: string | number | boolean | null;
  formula?: string;
}

export interface DetectedSheetTable {
  tableId: string;
  title: string;
  startRow: number;
  endRow: number;
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
}

export interface ParsedWorksheet {
  sheetName: string;
  sheetIndex: number;
  totalRows: number;
  nonEmptyRows: number;
  headers: string[];
  rows: Record<string, string>[];
  detectedTables: DetectedSheetTable[];
  cells: ParsedWorkbookCell[];
}

export interface ParsedMultiSheetWorkbook {
  fileName: string;
  sheets: ParsedWorksheet[];
  skippedEmptySheets: string[];
  totalSheets: number;
  totalNonEmptyRows: number;
  isMultiSheet: boolean;
}

type IndexedRow = { rowNumber: number; values: string[]; formulas: boolean[]; cols: number[] };

const HEADER_TOKEN_RE =
  /\b(name|title|role|account|code|gl|budget|amount|total|date|category|department|dept|program|fund|grant|vendor|status|id|type|pay|salary|wage|benefits|allocation|fte|hours|rate|cost|expense|revenue|income|actual|variance|balance|debit|credit|email|phone|city|state|zip|notes|description|item|line)\b/i;
const DATA_VALUE_RE =
  /^(?:\(?[-+$€£¥]\s*\d[\d,]*(?:\.\d+)?\s*%?\)?|\(?[-+]?\d[\d,]*\.\d+\s*%?\)?|\(?[-+]?\d{1,3}(?:,\d{3})+\s*%?\)?|[-+]?\d+(?:\.\d+)?\s*%|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})$/;

export function isExcelWorkbookFile(file: Pick<File, 'name' | 'type'>): boolean {
  const n = (file.name ?? '').trim().toLowerCase();
  if (n.endsWith('.csv') || n.endsWith('.tsv')) return false;
  if (n.endsWith('.xlsx') || n.endsWith('.xls') || n.endsWith('.ods')) return true;
  const t = (file.type ?? '').split(';')[0].trim().toLowerCase();
  return (
    t === 'application/vnd.ms-excel' ||
    t === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    t === 'application/vnd.oasis.opendocument.spreadsheet'
  );
}

function readBlob<T>(file: File, asBuffer: boolean): Promise<T> {
  if (!asBuffer && typeof file.text === 'function') return file.text() as Promise<T>;
  if (asBuffer && typeof FileReader === 'undefined') return file.arrayBuffer() as Promise<T>;
  return new Promise<T>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as T);
    r.onerror = () => rej(r.error ?? new Error('Could not read file.'));
    if (asBuffer) r.readAsArrayBuffer(file);
    else r.readAsText(file);
  });
}

function isDataCell(value: string, hasFormula: boolean): boolean {
  if (hasFormula) return true;
  const s = value.trim();
  if (!s) return false;
  if ((s.includes('@') && /\.\w{2,}$/.test(s)) || DATA_VALUE_RE.test(s)) return true;
  return /^-?\d+$/.test(s) && (Number(s) < 1990 || Number(s) > 2099);
}

function isHeaderRow(row: IndexedRow): boolean {
  const vals = row.cols.map((c) => row.values[c]);
  return (
    vals.length >= 2 &&
    vals.every((v, i) => v.length <= 64 && !isDataCell(v, row.formulas[row.cols[i]])) &&
    new Set(vals.map((v) => v.toLowerCase())).size === vals.length &&
    vals.some((v) => /[a-zA-Z]/.test(v))
  );
}

function startsSubTable(
  hdr: IndexedRow,
  data: IndexedRow[],
  cand: IndexedRow,
  next: IndexedRow | undefined,
  gapped: boolean,
): boolean {
  if (!data.length || !isHeaderRow(cand) || !next?.cols.length) return false;
  const colsChanged =
    hdr.cols.length !== cand.cols.length || hdr.cols.some((c, i) => c !== cand.cols[i]);
  const tokens = cand.cols.filter((c) => HEADER_TOKEN_RE.test(cand.values[c])).length;
  const nextData = next.cols.some((c) => isDataCell(next.values[c], next.formulas[c]));
  if (gapped) return colsChanged || tokens >= 2 || nextData;
  const numCols = hdr.cols.filter((c) =>
    data.some((r) => isDataCell(r.values[c] ?? '', r.formulas[c] ?? false)),
  );
  const brokeNum =
    numCols.length > 0 &&
    numCols.every((c) => !isDataCell(cand.values[c] ?? '', cand.formulas[c] ?? false)) &&
    nextData;
  return brokeNum || (colsChanged && tokens >= 2 && nextData);
}

function buildSubTable(
  sheetName: string,
  idx: number,
  banner: string | null,
  hdr: IndexedRow,
  data: IndexedRow[],
  multi: boolean,
): DetectedSheetTable {
  const counts = new Map<string, number>();
  const spec = hdr.cols.map((col) => {
    const base = hdr.values[col].trim() || `Column ${col + 1}`;
    const prev = counts.get(base) ?? 0;
    counts.set(base, prev + 1);
    return { col, name: prev === 0 ? base : `${base} (${prev + 1})` };
  });
  const headers = spec.map((h) => h.name);
  const rows = data.map((r) =>
    Object.fromEntries(spec.map((h) => [h.name, r.values[h.col] ?? ''])),
  );
  const title =
    banner ?? (multi ? `Table ${idx + 1}: ${headers.slice(0, 2).join(' / ')}` : sheetName);
  const endRow = data.length > 0 ? data[data.length - 1].rowNumber : hdr.rowNumber;
  return {
    tableId: `table-${idx + 1}`,
    title,
    startRow: hdr.rowNumber,
    endRow,
    headers,
    rows,
    rowCount: rows.length,
  };
}

function detectStackedTables(sheetName: string, rows: IndexedRow[]): DetectedSheetTable[] {
  const nonEmpty = rows.filter((r) => r.cols.length > 0);
  if (!nonEmpty.length) return [];
  let cursor = 0;
  let banner: string | null = null;
  while (cursor < rows.length && rows[cursor].cols.length < 2) {
    if (rows[cursor].cols.length === 1) banner = rows[cursor].values[rows[cursor].cols[0]];
    cursor += 1;
  }
  if (cursor >= rows.length)
    return [buildSubTable(sheetName, 0, null, nonEmpty[0], nonEmpty.slice(1), false)];

  const drafts = [] as Array<{ banner: string | null; header: IndexedRow; data: IndexedRow[] }>;
  let active = { banner, header: rows[cursor], data: [] as IndexedRow[] };
  let sawGap = false;
  const nextRow = (s: number) => rows.slice(s).find((r) => r.cols.length > 0);

  for (let i = cursor + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row.cols.length) {
      sawGap = true;
      continue;
    }
    if (row.cols.length === 1) {
      const cand = nextRow(i + 1);
      const cIdx = cand ? rows.indexOf(cand) : -1;
      if (cand && startsSubTable(active.header, active.data, cand, nextRow(cIdx + 1), true)) {
        drafts.push(active);
        active = { banner: row.values[row.cols[0]], header: cand, data: [] };
        sawGap = false;
        i = cIdx;
        continue;
      }
    } else if (startsSubTable(active.header, active.data, row, nextRow(i + 1), sawGap)) {
      drafts.push(active);
      active = { banner: null, header: row, data: [] };
      sawGap = false;
      continue;
    }
    active.data.push(row);
    sawGap = false;
  }
  drafts.push(active);
  return drafts.map((d, idx) =>
    buildSubTable(sheetName, idx, d.banner, d.header, d.data, drafts.length > 1),
  );
}

const READ_ARRAY_OPTS = { type: 'array' as const, cellFormula: true, cellNF: true, cellText: true };
const CSV_JSON_OPTS = { header: 1 as const, defval: '', raw: false, blankrows: false };

export async function readMultiSheetWorkbook(file: File): Promise<ParsedMultiSheetWorkbook> {
  const isTsv = /\.tsv$/i.test(file.name ?? '') || /tab-separated/i.test(file.type ?? '');
  const isDelimited = isTsv || /\.csv$/i.test(file.name ?? '') || !isExcelWorkbookFile(file);
  // eslint-disable-next-line no-restricted-syntax -- Lazy-load SheetJS only when a spreadsheet file is read.
  const XLSX = await import('xlsx');
  const wb = isDelimited
    ? await readBlob<string>(file, false).then((t) =>
        t.trim()
          ? XLSX.read(t, { type: 'string', raw: true, ...(isTsv ? { FS: '\t' } : {}) })
          : null,
      )
    : XLSX.read(await readBlob<ArrayBuffer>(file, true), READ_ARRAY_OPTS);

  const sheets: ParsedWorksheet[] = [];
  const skippedEmptySheets: string[] = [];
  if (!wb)
    return {
      fileName: file.name,
      sheets,
      skippedEmptySheets,
      totalSheets: 0,
      totalNonEmptyRows: 0,
      isMultiSheet: false,
    };

  wb.SheetNames.forEach((sheetName, sheetIndex) => {
    const ws = wb.Sheets[sheetName];
    const ref = ws?.['!ref'];
    if (!ws || !ref) {
      skippedEmptySheets.push(sheetName);
      return;
    }
    const range = XLSX.utils.decode_range(ref);
    const cells: ParsedWorkbookCell[] = [];
    const indexed: IndexedRow[] = [];
    let lastRow = 0;
    let nonEmptyRows = 0;

    for (let r = 0; r <= range.e.r; r += 1) {
      const values: string[] = [];
      const formulas: boolean[] = [];
      const cols: number[] = [];
      for (let c = 0; c <= range.e.c; c += 1) {
        const cellRef = XLSX.utils.encode_cell({ r, c });
        const cell = ws[cellRef] as CellObject | undefined;
        const val = cell
          ? String(cell.w ?? XLSX.utils.format_cell(cell) ?? cell.v ?? '').trim()
          : '';
        const fStr = cell?.f
          ? String(cell.f).trim()
          : isDelimited && /^=.+/.test(val)
            ? val.slice(1).trim()
            : undefined;
        values.push(val);
        formulas.push(Boolean(fStr));
        if (val.length > 0 || fStr) {
          cols.push(c);
          const rawValue =
            cell?.v == null ? null : cell.v instanceof Date ? cell.v.toISOString() : cell.v;
          const entry: ParsedWorkbookCell = {
            cellRef,
            rowNumber: r + 1,
            colIndex: c,
            value: val,
            rawValue,
          };
          if (fStr) entry.formula = fStr;
          cells.push(entry);
        }
      }
      if (cols.length > 0) {
        nonEmptyRows += 1;
        lastRow = r + 1;
      }
      indexed.push({ rowNumber: r + 1, values, formulas, cols });
    }
    if (!nonEmptyRows) {
      skippedEmptySheets.push(sheetName);
      return;
    }
    const detectedTables = detectStackedTables(sheetName, indexed.slice(0, lastRow));
    const headers = detectedTables[0]?.headers ?? [];
    const rows = detectedTables[0]?.rows ?? [];
    sheets.push({
      sheetName,
      sheetIndex,
      totalRows: lastRow,
      nonEmptyRows,
      headers,
      rows,
      detectedTables,
      cells,
    });
  });

  const totalNonEmptyRows = sheets.reduce((sum, s) => sum + s.nonEmptyRows, 0);
  const totalSheets = sheets.length;
  return {
    fileName: file.name,
    sheets,
    skippedEmptySheets,
    totalSheets,
    totalNonEmptyRows,
    isMultiSheet: totalSheets > 1,
  };
}

export async function readWorkbookFirstSheetCsv(file: File): Promise<string> {
  if (!isExcelWorkbookFile(file)) return readBlob<string>(file, false);
  // eslint-disable-next-line no-restricted-syntax -- Lazy-load SheetJS only when an Excel workbook is selected.
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await readBlob<ArrayBuffer>(file, true), { type: 'array', raw: false });
  const cnt = (row: unknown[]) => row.filter((c) => String(c ?? '').trim().length > 0).length;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = (ws ? XLSX.utils.sheet_to_json<unknown[]>(ws, CSV_JSON_OPTS) : []).filter(
      (r) => Array.isArray(r) && cnt(r) > 0,
    );
    if (!rows.length) continue;
    const hit = rows.slice(0, 8).findIndex((r) => cnt(r) >= 2);
    const slice = rows.slice(cnt(rows[0]) < 2 && hit > 0 ? hit : 0);
    return XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(slice), { blankrows: false });
  }
  return '';
}
