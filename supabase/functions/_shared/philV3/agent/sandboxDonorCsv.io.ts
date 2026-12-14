/**
 * Pure, zero-I/O deterministic donor CSV cleaner for `run_computer_sandbox`.
 *
 * Normalizes donor headers, parses currency amounts to integer cents without
 * IEEE-754 drift, deduplicates rows by canonical SHA-256, and flags invalid
 * dates or emails without fabricating missing data.
 */

import { formatCentsDecimalPure, parseCurrencyToCentsPure } from './sandboxComputeEngines.io.ts';
import {
  type CleanCsvSandboxResult,
  type CleanCsvTaskInput,
  SANDBOX_CAPS,
  type SandboxCleanedCsvRow,
  type SandboxCsvIssue,
  sha256HexPure,
} from './sandboxWorker.io.ts';

const DONOR_ALIASES: Readonly<Record<string, string>> = {
  donor: 'donor_name',
  donor_name: 'donor_name',
  full_name: 'donor_name',
  constituent: 'donor_name',
  constituent_name: 'donor_name',
  name: 'donor_name',
  first_name: 'first_name',
  firstname: 'first_name',
  last_name: 'last_name',
  lastname: 'last_name',
  email: 'email',
  e_mail: 'email',
  email_address: 'email',
  donor_email: 'email',
  amount: 'amount',
  gift_amount: 'amount',
  donation_amount: 'amount',
  donation: 'amount',
  gift_total: 'amount',
  total_amount: 'amount',
  date: 'gift_date',
  gift_date: 'gift_date',
  donation_date: 'gift_date',
  received_date: 'gift_date',
  close_date: 'gift_date',
};

interface ParsedGridRow {
  readonly rowNumber: number;
  readonly cells: readonly string[];
  readonly unclosedQuote: boolean;
}

function parseCsvRows(csvText: string): ParsedGridRow[] {
  const text = csvText.replace(/^\uFEFF/, '');
  const out: ParsedGridRow[] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let startLine = 1;
  let line = 1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else inQuotes = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        cell += '\n';
        line += 1;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell.trim().length === 0) {
      cell = '';
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      if (row.length > 1 || row[0].length > 0) {
        out.push({ rowNumber: startLine, cells: row, unclosedQuote: false });
      }
      row = [];
      cell = '';
      line += 1;
      startLine = line;
    } else cell += ch;
  }
  if (inQuotes || cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.length > 1 || row[0].length > 0 || inQuotes) {
      out.push({ rowNumber: startLine, cells: row, unclosedQuote: inQuotes });
    }
  }
  return out;
}

function normalizeIsoDatePure(raw: string): string | null {
  const t = raw.trim();
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(t);
  const us = !iso ? /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t) : null;
  if (!iso && !us) return null;
  const y = Number(iso ? iso[1] : us![3]);
  const m = Number(iso ? iso[2] : us![1]);
  const d = Number(iso ? iso[3] : us![2]);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const serializeCsvCells = (cells: readonly string[]): string =>
  cells.map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',');

const csvIssue = (
  rowNumber: number,
  column: string,
  code: string,
  message: string,
  rawValue = '',
): SandboxCsvIssue => ({ rowNumber, column, code, message, rawValue });

export async function runDonorCsvInProcess(
  input: CleanCsvTaskInput,
): Promise<CleanCsvSandboxResult> {
  const inputSha256 = await sha256HexPure(input.csvText);
  const grid = parseCsvRows(input.csvText);
  if (grid.length === 0) {
    return {
      operation: 'clean_donor_csv',
      requiresHumanConfirmation: true,
      inputSha256,
      outputSha256: await sha256HexPure(''),
      headers: [],
      rows: [],
      normalizedCsv: '',
      issues: [],
      summary: {
        totalRows: 0,
        cleanRows: 0,
        malformedRows: 0,
        duplicateRows: 0,
        issueCount: 0,
        amountTotalsCents: {},
      },
    };
  }
  const normCol = (raw: string, idx: number, track: Set<string>): string => {
    const slug = raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const base = DONOR_ALIASES[slug] ?? (slug || `column_${idx + 1}`);
    let cand = base;
    for (let s = 2; track.has(cand); s += 1) cand = `${base}_${s}`;
    track.add(cand);
    return cand;
  };
  const used = new Set<string>();
  const headers = grid[0].cells.map((h, idx) => normCol(h, idx, used));
  const dataRecs = grid.slice(1, SANDBOX_CAPS.maxRows + 1);
  const amtCols = new Set(
    headers.filter((h) => h === 'amount' || h.endsWith('_amount') || h.endsWith('_cents')),
  );
  const dtCols = new Set(headers.filter((h) => h === 'gift_date' || h.endsWith('_date')));
  const emCols = new Set(headers.filter((h) => h === 'email' || h.endsWith('_email')));
  const reqCols = new Set<string>();
  const issues: SandboxCsvIssue[] = [];
  for (const req of input.requiredColumns ?? []) {
    const n = normCol(req, 0, new Set());
    if (headers.includes(n)) reqCols.add(n);
    else issues.push(csvIssue(1, n, 'missing_required_column', `Missing column ${n}`));
  }

  const amountTotalsCents: Record<string, number> = Object.fromEntries(
    [...amtCols].map((c) => [c, 0]),
  );
  const seen = new Map<string, number>();
  const rows: SandboxCleanedCsvRow[] = [];
  const cleanLines = [serializeCsvCells(headers)];
  let cleanRows = 0;
  let malformedRows = 0;
  let duplicateRows = 0;

  for (const rec of dataRecs) {
    const rowIssues: SandboxCsvIssue[] = [];
    if (rec.unclosedQuote || rec.cells.length !== headers.length) {
      rowIssues.push(
        csvIssue(
          rec.rowNumber,
          '*',
          rec.unclosedQuote ? 'unclosed_quote' : 'column_count_mismatch',
          'Malformed CSV row structure',
          rec.cells.join('|').slice(0, 120),
        ),
      );
    }
    const values: Record<string, string> = {};
    const amountCents: Record<string, number | null> = {};
    for (let i = 0; i < headers.length; i += 1) {
      const col = headers[i];
      const raw = rec.cells[i] ?? '';
      if (reqCols.has(col) && raw.length === 0) {
        rowIssues.push(csvIssue(rec.rowNumber, col, 'missing_required_value', `Missing ${col}`));
      }
      if (amtCols.has(col)) {
        const cents = raw.length === 0 ? null : parseCurrencyToCentsPure(raw);
        if (raw.length > 0 && cents === null) {
          rowIssues.push(
            csvIssue(rec.rowNumber, col, 'invalid_amount', `Invalid amount`, raw.slice(0, 80)),
          );
        }
        amountCents[col] = cents;
        values[col] = cents !== null ? formatCentsDecimalPure(cents) : raw;
      } else if (dtCols.has(col)) {
        const iso = raw.length === 0 ? '' : normalizeIsoDatePure(raw);
        if (raw.length > 0 && iso === null) {
          rowIssues.push(
            csvIssue(rec.rowNumber, col, 'invalid_date', `Invalid date`, raw.slice(0, 80)),
          );
        }
        values[col] = iso ?? raw;
      } else if (emCols.has(col)) {
        const okEmail =
          raw.length === 0 ||
          (raw.length <= 254 && !raw.includes('..') && /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(raw));
        if (!okEmail) {
          rowIssues.push(
            csvIssue(rec.rowNumber, col, 'invalid_email', `Invalid email`, raw.slice(0, 80)),
          );
        }
        values[col] = raw.length > 0 && okEmail ? raw.toLowerCase() : raw;
      } else {
        values[col] = raw;
      }
    }

    const rowSha256 = await sha256HexPure(JSON.stringify(headers.map((h) => [h, values[h]])));
    const valid =
      rowIssues.length === 0 && issues.every((iss) => iss.code !== 'missing_required_column');
    const dupRow = seen.get(rowSha256) ?? null;
    if (dupRow !== null) {
      rowIssues.push(
        csvIssue(rec.rowNumber, '*', 'duplicate_row', `Duplicate of row ${dupRow}`, rowSha256),
      );
    } else {
      seen.set(rowSha256, rec.rowNumber);
    }
    issues.push(...rowIssues);
    const status = !valid ? 'malformed' : dupRow !== null ? 'duplicate' : 'clean';
    if (status === 'malformed') malformedRows += 1;
    else if (status === 'duplicate') duplicateRows += 1;
    else {
      cleanRows += 1;
      cleanLines.push(serializeCsvCells(headers.map((h) => values[h])));
      for (const col of amtCols) {
        if (typeof amountCents[col] === 'number') amountTotalsCents[col] += amountCents[col]!;
      }
    }
    rows.push({
      rowNumber: rec.rowNumber,
      status,
      valid,
      isDuplicate: dupRow !== null,
      duplicateOfRow: dupRow,
      rowSha256,
      values,
      amountCents,
    });
  }

  const normalizedCsv = cleanLines.join('\n');
  return {
    operation: 'clean_donor_csv',
    requiresHumanConfirmation: true,
    inputSha256,
    outputSha256: await sha256HexPure(normalizedCsv),
    headers,
    rows,
    normalizedCsv,
    issues,
    summary: {
      totalRows: dataRecs.length,
      cleanRows,
      malformedRows,
      duplicateRows,
      issueCount: issues.length,
      amountTotalsCents,
    },
  };
}
