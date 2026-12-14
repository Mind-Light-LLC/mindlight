import type { CellObject } from 'xlsx';

export const PHIL_SPREADSHEET_ACCEPT =
  '.csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.tsv,.ods,text/tab-separated-values,application/vnd.oasis.opendocument.spreadsheet';

export interface ParsedSubTableSummary {
  tableId: string;
  title: string;
  startRow: number;
  endRow: number;
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
}

export interface ParsedWorksheetSummary {
  sheetName: string;
  sheetIndex: number;
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
  totalRows: number;
  nonEmptyRows: number;
  formulaCount: number;
  detectedTables: readonly ParsedSubTableSummary[];
}

export interface WorkbookSelectionState {
  rows: Record<string, string>[];
  headers: string[];
  fileName: string;
  sheets?: readonly ParsedWorksheetSummary[];
  selectedSheetName?: string;
  selectedTableId?: string;
  isMultiSheetWorkbook?: boolean;
}

type ParsedPhilWorkbook = {
  fileName: string;
  sheets: ParsedWorksheetSummary[];
  totalWorkbookRows: number;
  isMultiSheetWorkbook: boolean;
};

type IndexedRow = { rowNumber: number; values: string[]; formulas: boolean[]; cols: number[] };

const HEADER_TOKEN_RE =
  /\b(name|title|role|account|code|gl|budget|amount|total|date|category|department|dept|program|fund|grant|vendor|status|id|type|pay|salary|wage|benefits|allocation|fte|hours|rate|cost|expense|revenue|income|actual|variance|balance|debit|credit|email|phone|city|state|zip|notes|description|item|line)\b/i;
const DATA_VALUE_RE =
  /^(?:\(?[-+$€£¥]\s*\d[\d,]*(?:\.\d+)?\s*%?\)?|\(?[-+]?\d[\d,]*\.\d+\s*%?\)?|\(?[-+]?\d{1,3}(?:,\d{3})+\s*%?\)?|[-+]?\d+(?:\.\d+)?\s*%|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})$/;

const isBinaryWorkbook = (f: Pick<File, 'name' | 'type'>): boolean =>
  !/\.(csv|tsv)$/i.test(f.name ?? '') &&
  (/\.(xlsx?|ods)$/i.test(f.name ?? '') ||
    /ms-excel|spreadsheetml\.sheet|opendocument\.spreadsheet/i.test(f.type ?? ''));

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

function isHeaderCandidate(row: IndexedRow): boolean {
  const vals = row.cols.map((c) => row.values[c]);
  return (
    vals.length >= 2 &&
    vals.every((v, i) => v.length <= 64 && !isDataCell(v, row.formulas[row.cols[i]])) &&
    new Set(vals.map((v) => v.toLowerCase())).size === vals.length &&
    vals.some((v) => /[a-zA-Z]/.test(v))
  );
}

function startsNewTable(
  hdr: IndexedRow,
  data: IndexedRow[],
  cand: IndexedRow,
  next: IndexedRow | undefined,
  gapped: boolean,
): boolean {
  if (!data.length || !isHeaderCandidate(cand) || !next?.cols.length) return false;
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

function buildTableSummary(
  sheetName: string,
  idx: number,
  banner: string | null,
  hdr: IndexedRow,
  data: IndexedRow[],
  multi: boolean,
): ParsedSubTableSummary {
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

function detectSheetSubTables(sheetName: string, rows: IndexedRow[]): ParsedSubTableSummary[] {
  const nonEmpty = rows.filter((r) => r.cols.length > 0);
  if (!nonEmpty.length) return [];
  let cursor = 0;
  let banner: string | null = null;
  while (cursor < rows.length && rows[cursor].cols.length < 2) {
    if (rows[cursor].cols.length === 1) banner = rows[cursor].values[rows[cursor].cols[0]];
    cursor += 1;
  }
  if (cursor >= rows.length)
    return [buildTableSummary(sheetName, 0, null, nonEmpty[0], nonEmpty.slice(1), false)];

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
      if (cand && startsNewTable(active.header, active.data, cand, nextRow(cIdx + 1), true)) {
        drafts.push(active);
        active = { banner: row.values[row.cols[0]], header: cand, data: [] };
        sawGap = false;
        i = cIdx;
        continue;
      }
    } else if (startsNewTable(active.header, active.data, row, nextRow(i + 1), sawGap)) {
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
    buildTableSummary(sheetName, idx, d.banner, d.header, d.data, drafts.length > 1),
  );
}

const READ_BIN_OPTS = { type: 'array' as const, cellFormula: true, cellNF: true, cellText: true };

export async function parsePhilSpreadsheetFile(file: File): Promise<ParsedPhilWorkbook> {
  const isTsv = /\.tsv$/i.test(file.name ?? '') || /tab-separated/i.test(file.type ?? '');
  // eslint-disable-next-line no-restricted-syntax -- Lazy-load SheetJS only when a spreadsheet file is selected.
  const XLSX = await import('xlsx');
  const wb = isBinaryWorkbook(file)
    ? XLSX.read(await readBlob<ArrayBuffer>(file, true), READ_BIN_OPTS)
    : await readBlob<string>(file, false).then((t) =>
        t.trim()
          ? XLSX.read(t, { type: 'string', raw: true, ...(isTsv ? { FS: '\t' } : {}) })
          : null,
      );

  if (!wb)
    return { fileName: file.name, sheets: [], totalWorkbookRows: 0, isMultiSheetWorkbook: false };

  const sheets: ParsedWorksheetSummary[] = [];
  wb.SheetNames.forEach((sheetName, sheetIndex) => {
    const ws = wb.Sheets[sheetName];
    const ref = ws?.['!ref'];
    if (!ws || !ref) return;
    const range = XLSX.utils.decode_range(ref);
    const indexed: IndexedRow[] = [];
    let lastRow = 0;
    let nonEmptyRows = 0;
    let formulaCount = 0;

    for (let r = 0; r <= range.e.r; r += 1) {
      const values: string[] = [];
      const formulas: boolean[] = [];
      const cols: number[] = [];
      for (let c = 0; c <= range.e.c; c += 1) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as CellObject | undefined;
        const val = cell
          ? String(cell.w ?? XLSX.utils.format_cell(cell) ?? cell.v ?? '').trim()
          : '';
        const hasF = Boolean(cell?.f);
        if (hasF) formulaCount += 1;
        values.push(val);
        formulas.push(hasF);
        if (val.length > 0 || hasF) cols.push(c);
      }
      if (cols.length > 0) {
        nonEmptyRows += 1;
        lastRow = r + 1;
      }
      indexed.push({ rowNumber: r + 1, values, formulas, cols });
    }
    if (!nonEmptyRows) return;

    const detectedTables = detectSheetSubTables(sheetName, indexed.slice(0, lastRow));
    const headers = detectedTables[0]?.headers ?? [];
    const rows = detectedTables[0]?.rows ?? [];
    const rowCount = detectedTables.reduce((sum, t) => sum + t.rowCount, 0) || rows.length;
    sheets.push({
      sheetName,
      sheetIndex,
      headers,
      rows,
      rowCount,
      totalRows: lastRow,
      nonEmptyRows,
      formulaCount,
      detectedTables,
    });
  });

  const totalWorkbookRows = sheets.reduce((sum, s) => sum + s.rowCount, 0);
  return {
    fileName: file.name,
    sheets,
    totalWorkbookRows,
    isMultiSheetWorkbook: sheets.length > 1,
  };
}

const GOLD = 'var(--ml-color-accent-gold, #8b6c2f)';
const GOLD_BG = 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.12))';
const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
const BORDER = 'var(--ml-color-border-strong, #d6d3d1)';
const SURFACE = 'var(--ml-color-surface-elevated, #ffffff)';

export function pillTabStyle(selected: boolean): Record<string, string | number> {
  return {
    borderColor: selected ? GOLD : BORDER,
    background: selected ? GOLD_BG : SURFACE,
    color: selected ? GOLD : MUTED,
    fontWeight: selected ? 700 : 500,
  };
}

export function createUploadFromWorkbook(wb: ParsedPhilWorkbook): WorkbookSelectionState | null {
  const first = wb.sheets.find((s) => s.headers.length > 0 && s.rows.length > 0) ?? wb.sheets[0];
  if (!first || !first.headers.length || !first.rows.length) return null;
  const primary = first.detectedTables[0];
  const headers = primary ? primary.headers : first.headers;
  const rows = primary ? primary.rows : first.rows;
  const base: WorkbookSelectionState = {
    fileName: wb.fileName,
    headers,
    rows,
    sheets: wb.sheets,
    selectedSheetName: first.sheetName,
    isMultiSheetWorkbook: wb.isMultiSheetWorkbook,
  };
  if (first.detectedTables.length > 1 && primary) base.selectedTableId = primary.tableId;
  return base;
}

export function selectWorksheetState(
  cur: WorkbookSelectionState,
  s: ParsedWorksheetSummary,
): WorkbookSelectionState {
  const first = s.detectedTables[0];
  const selectedTableId = s.detectedTables.length > 1 ? first?.tableId : undefined;
  return {
    ...cur,
    headers: first ? first.headers : s.headers,
    rows: first ? first.rows : s.rows,
    selectedSheetName: s.sheetName,
    selectedTableId,
  };
}

export function selectSubTableState(
  cur: WorkbookSelectionState,
  sheetName: string,
  t: ParsedSubTableSummary,
): WorkbookSelectionState {
  return {
    ...cur,
    headers: t.headers,
    rows: t.rows,
    selectedSheetName: sheetName,
    selectedTableId: t.tableId,
  };
}
