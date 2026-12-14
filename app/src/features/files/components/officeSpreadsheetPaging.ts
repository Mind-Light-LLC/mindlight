import type React from 'react';
import type { CellObject } from 'xlsx';
import { radius, typography } from '@styles/tokens';
import type { ParsedSheetPreview } from '../utils/officePreviewParser';

export const PREVIEW_INK = 'var(--ml-color-text-primary, #1a1a17)';
export const PREVIEW_MUTED = 'var(--ml-color-text-muted, #6b6a64)';
export const PREVIEW_BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))';
export const PREVIEW_BORDER_STRONG = 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.16))';
export const PREVIEW_SURFACE = 'var(--ml-color-surface-elevated, #ffffff)';
export const PREVIEW_BG_MUTED = 'var(--ml-color-bg-muted, rgba(26, 26, 23, 0.04))';
export const PREVIEW_GOLD = 'var(--ml-color-accent-gold, #8b6c2f)';
export const PREVIEW_GOLD_SOFT = 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.12))';

export const PREVIEW_STYLES = {
  pageBtn: {
    padding: '0.28rem 0.65rem',
    borderRadius: 8,
    border: `1px solid ${PREVIEW_BORDER_STRONG}`,
    background: PREVIEW_SURFACE,
    color: PREVIEW_GOLD,
    fontWeight: 700,
    fontSize: typography.xs,
    cursor: 'pointer',
  } satisfies React.CSSProperties,
  th: {
    textAlign: 'left',
    padding: '0.45rem 0.6rem',
    borderBottom: `1px solid ${PREVIEW_BORDER_STRONG}`,
    borderRight: `1px solid ${PREVIEW_BORDER}`,
    background: PREVIEW_BG_MUTED,
    fontWeight: 700,
    whiteSpace: 'nowrap',
    position: 'sticky',
    top: 0,
  } satisfies React.CSSProperties,
  td: {
    padding: '0.4rem 0.6rem',
    borderBottom: `1px solid ${PREVIEW_BORDER}`,
    borderRight: `1px solid ${PREVIEW_BORDER}`,
    verticalAlign: 'top',
  } satisfies React.CSSProperties,
  article: {
    maxWidth: '52rem',
    margin: '0 auto',
    padding: '1.5rem 1.75rem',
    borderRadius: radius.lg,
    border: `1px solid ${PREVIEW_BORDER}`,
    background: PREVIEW_SURFACE,
    color: PREVIEW_INK,
    fontSize: typography.sm,
    lineHeight: 1.65,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
  } satisfies React.CSSProperties,
  dlBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.6rem 1.1rem',
    borderRadius: radius.pill,
    border: `1px solid ${PREVIEW_BORDER}`,
    background: PREVIEW_GOLD_SOFT,
    color: PREVIEW_GOLD,
    fontWeight: 800,
    fontSize: typography.sm,
    cursor: 'pointer',
  } satisfies React.CSSProperties,
  tablist: {
    display: 'flex',
    gap: '0.35rem',
    padding: '0.55rem 1rem',
    borderBottom: `1px solid ${PREVIEW_BORDER}`,
    background: PREVIEW_SURFACE,
    overflowX: 'auto',
    flexShrink: 0,
  } satisfies React.CSSProperties,
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    background: PREVIEW_SURFACE,
    border: `1px solid ${PREVIEW_BORDER}`,
    fontSize: typography.xs,
    color: PREVIEW_INK,
  } satisfies React.CSSProperties,
};

export function sheetTabButtonStyle(selected: boolean): React.CSSProperties {
  return {
    padding: '0.28rem 0.7rem',
    borderRadius: 8,
    border: `1px solid ${selected ? PREVIEW_GOLD : PREVIEW_BORDER_STRONG}`,
    background: selected ? PREVIEW_GOLD_SOFT : 'transparent',
    color: selected ? PREVIEW_GOLD : PREVIEW_MUTED,
    fontWeight: selected ? 700 : 500,
    fontSize: typography.xs,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  };
}

interface FullSpreadsheetPreview {
  mode: 'spreadsheet';
  sheets: ParsedSheetPreview[];
}

interface PagedSheetSlice {
  headerRow: string[];
  bodyRows: string[][];
  shownRows: number;
  hiddenRows: number;
  hiddenCols: number;
}

export async function parseFullSpreadsheetBytes(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string | null,
): Promise<FullSpreadsheetPreview | null> {
  if (bytes.byteLength === 0) return null;
  try {
    const lowerMime = (mimeType ?? '').toLowerCase();
    const isTsv = /\.tsv$/i.test(fileName) || lowerMime.includes('tab-separated');
    const isDelimitedText = isTsv || /\.csv$/i.test(fileName) || lowerMime.includes('csv');

    // eslint-disable-next-line no-restricted-syntax -- Lazy-load SheetJS inside lazy OfficeTextPreview.
    const XLSX = await import('xlsx');
    const workbook = isDelimitedText
      ? XLSX.read(new TextDecoder('utf-8').decode(bytes), {
          type: 'string',
          raw: true,
          ...(isTsv ? { FS: '\t' } : {}),
        })
      : XLSX.read(bytes, { type: 'array', cellNF: true, cellText: true });

    if (!workbook.SheetNames?.length) return null;

    const sheets: ParsedSheetPreview[] = workbook.SheetNames.map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const ref = sheet?.['!ref'];
      if (!sheet || !ref) return { name: sheetName, rows: [], totalRows: 0, totalCols: 0 };

      const range = XLSX.utils.decode_range(ref);
      const grid: string[][] = [];
      let lastRow = -1;
      let lastCol = -1;

      for (let r = 0; r <= range.e.r; r += 1) {
        const rowCells: string[] = [];
        for (let c = 0; c <= range.e.c; c += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r, c })] as CellObject | undefined;
          const val = cell ? String(cell.w ?? XLSX.utils.format_cell(cell) ?? cell.v ?? '') : '';
          rowCells.push(val);
          if (val.length > 0 || cell?.f) {
            if (r > lastRow) lastRow = r;
            if (c > lastCol) lastCol = c;
          }
        }
        grid.push(rowCells);
      }

      if (lastRow < 0 || lastCol < 0) {
        return { name: sheetName, rows: [], totalRows: 0, totalCols: 0 };
      }

      const totalRows = lastRow + 1;
      const totalCols = lastCol + 1;
      const rows = grid
        .slice(0, totalRows)
        .map((row) => Array.from({ length: totalCols }, (_, c) => row[c] ?? ''));
      return { name: sheetName, rows, totalRows, totalCols };
    });

    return { mode: 'spreadsheet', sheets };
  } catch {
    return null;
  }
}

export function slicePagedSheet(
  sheet: ParsedSheetPreview | undefined,
  rowLimit: number,
  colLimit: number,
): PagedSheetSlice {
  if (!sheet || sheet.rows.length === 0) {
    return { headerRow: [], bodyRows: [], shownRows: 0, hiddenRows: 0, hiddenCols: 0 };
  }
  const effectiveCols = Math.min(sheet.totalCols, colLimit);
  const visibleRows = sheet.rows.slice(0, rowLimit).map((row) => row.slice(0, effectiveCols));
  const shownRows = visibleRows.length;
  return {
    headerRow: visibleRows[0] ?? [],
    bodyRows: visibleRows.slice(1),
    shownRows,
    hiddenRows: Math.max(0, sheet.totalRows - shownRows),
    hiddenCols: Math.max(0, sheet.totalCols - effectiveCols),
  };
}
