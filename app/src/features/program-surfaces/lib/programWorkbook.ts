import { orgLocalDate } from '@lib/orgLocalDate';

/**
 * The whole-program workbook: one .xlsx, a tab per module.
 *
 * Assembled from the same reads the workspace already makes: the surface's
 * modules, every `program_surface_records` row grouped by module, and the
 * spine's outcome rows. Tabs:
 *   - Summary: program name, generated-at, spec completeness, per-module counts.
 *   - One tab per surface module, rows shaped like the per-module CSV (the
 *     union of `data` keys in first-seen order, plus `updated_at`).
 *   - Outcomes: metric / target / current for every declared target.
 *
 * Pure builders over `xlsx` (the repo's established spreadsheet dependency;
 * grants' exportPipeline is the precedent), returning the workbook and the Blob
 * separately so tests never need a DOM. Sheet names honor the format's 31-char
 * limit and forbidden characters, deduped with numeric suffixes so two modules
 * titled the same never silently overwrite each other's tab.
 */

import * as XLSX from 'xlsx';
import type { ProgramSurfaceRecord } from '@api';
import type { ProgramSurfaceModuleV1 } from '@/lib/programSurfaceV1';

export interface WorkbookOutcomeRow {
  metric: string;
  target: string | null;
  current: string | null;
}

export interface BuildProgramWorkbookArgs {
  programName: string;
  /** 0..100 spec completeness shown on the Summary tab. */
  spinePercent: number;
  /** Surface modules in render order; each becomes a tab. */
  modules: ProgramSurfaceModuleV1[];
  /** Every record for the program, any module order. */
  records: ProgramSurfaceRecord[];
  outcomes: WorkbookOutcomeRow[];
  /** Injected so builds are reproducible in tests. */
  generatedAt: Date;
}

/** Excel sheet names: max 31 chars, none of []:*?/\ and never empty. */
export function sanitizeSheetName(title: string, taken: Set<string>): string {
  const cleaned = title
    .replace(/[[\]:*?/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (cleaned.length > 0 ? cleaned : 'Module').slice(0, 31);
  if (!taken.has(base)) {
    taken.add(base);
    return base;
  }
  for (let n = 2; ; n += 1) {
    const suffix = ` (${n})`;
    const candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) {
      taken.add(candidate);
      return candidate;
    }
  }
}

/** The safe filename stem ("Community Food Pantry" -> "community-food-pantry"). */
export function workbookFileName(programName: string, generatedAt: Date): string {
  const stem = programName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const ymd = orgLocalDate(generatedAt);
  return `${stem.length > 0 ? stem : 'program'}-${ymd}.xlsx`;
}

/** Union of record `data` keys in first-seen order (mirrors the CSV export). */
function moduleColumns(records: readonly ProgramSurfaceRecord[]): string[] {
  const keys: string[] = [];
  for (const record of records) {
    for (const key of Object.keys(record.data ?? {})) {
      if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

function cellValue(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Build the workbook. Pure: no DOM, no fetch, deterministic given its args. */
export function buildProgramWorkbook(args: BuildProgramWorkbookArgs): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  const taken = new Set<string>();

  const byModule = new Map<string, ProgramSurfaceRecord[]>();
  for (const record of args.records) {
    const rows = byModule.get(record.module_id) ?? [];
    rows.push(record);
    byModule.set(record.module_id, rows);
  }

  const summaryRows: Array<Record<string, string | number>> = [
    { Field: 'Program', Value: args.programName },
    { Field: 'Generated', Value: args.generatedAt.toISOString() },
    { Field: 'Spec complete', Value: `${args.spinePercent}%` },
    { Field: 'Outcome targets', Value: args.outcomes.length },
  ];
  for (const module of args.modules) {
    summaryRows.push({
      Field: `Records in ${module.title}`,
      Value: (byModule.get(module.id) ?? []).length,
    });
  }
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(summaryRows),
    sanitizeSheetName('Summary', taken),
  );

  for (const module of args.modules) {
    const records = byModule.get(module.id) ?? [];
    const columns = moduleColumns(records);
    const rows = records.map((record) => {
      const row: Record<string, string | number> = {};
      for (const key of columns) row[key] = cellValue((record.data ?? {})[key]);
      row.updated_at = cellValue(record.updated_at);
      return row;
    });
    const sheet =
      rows.length > 0
        ? XLSX.utils.json_to_sheet(rows)
        : XLSX.utils.aoa_to_sheet([[...columns, 'updated_at'], ['No records yet']]);
    XLSX.utils.book_append_sheet(workbook, sheet, sanitizeSheetName(module.title, taken));
  }

  const outcomeRows = args.outcomes.map((o) => ({
    Metric: o.metric,
    Target: o.target ?? '',
    Current: o.current ?? '',
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    outcomeRows.length > 0
      ? XLSX.utils.json_to_sheet(outcomeRows)
      : XLSX.utils.aoa_to_sheet([['Metric', 'Target', 'Current']]),
    sanitizeSheetName('Outcomes', taken),
  );

  return workbook;
}

/** The workbook as a Blob (kept apart from the DOM download for testability). */
export function workbookBlob(workbook: XLSX.WorkBook): Blob {
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** Trigger a browser download. No-op outside a DOM. */
export function downloadWorkbook(filename: string, workbook: XLSX.WorkBook): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(workbookBlob(workbook));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
