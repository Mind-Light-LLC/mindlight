/** Pure helpers for payroll period grouping, staff ref parsing, and 100% split validation. */

export type PayrollFunctionType = 'program' | 'management' | 'fundraising';

export type PayrollAllocationRow = {
  id?: string;
  period_start?: string | null;
  period_end?: string | null;
  employee_ref?: string | null;
  gross_amount?: number | string | null;
  function_type?: string | null;
  program_id?: string | null;
  allocation_pct?: number | string | null;
  deleted_at?: string | null;
};

export type SplitDraftLine = {
  key: string;
  function_type: PayrollFunctionType;
  program_id: string | null;
  allocation_pct: number;
};

export type PayrollPeriodGroup = {
  key: string;
  period_start: string;
  period_end: string;
  employee_ref: string | null;
  label: string;
  rows: PayrollAllocationRow[];
  totalGross: number;
  totalPct: number;
  isComplete: boolean;
  byFunction: Record<PayrollFunctionType, number>;
};

export interface ParsedEmployeeRef {
  displayName: string | null;
  roleLabel: string | null;
}

export interface GroupProgramSummary {
  programPills: string[];
  supportPills: string[];
}

export const FUNCTION_TYPES: PayrollFunctionType[] = ['program', 'management', 'fundraising'];

export const FUNCTION_LABELS: Record<PayrollFunctionType, string> = {
  program: 'Program',
  management: 'Management',
  fundraising: 'Fundraising',
};

const PCT_TOLERANCE = 0.02;

export function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function roundPct(value: number): number {
  return Math.round(value * 100) / 100;
}

export function sumAllocationPct(
  rows: readonly { allocation_pct?: number | string | null }[],
): number {
  return roundPct(rows.reduce((sum, row) => sum + toNumber(row.allocation_pct), 0));
}

export function isCompleteSplit(totalPct: number): boolean {
  return Math.abs(totalPct - 100) <= PCT_TOLERANCE;
}

export function periodKey(
  periodStart: string,
  periodEnd: string,
  employeeRef: string | null = null,
): string {
  return `${periodStart}|${periodEnd}|${employeeRef ?? ''}`;
}

/**
 * Parses an employee reference such as `"Muniz, Brandy (Emp #862 - Executive Director)"`
 * into `{ displayName: 'Brandy Muniz', roleLabel: 'Executive Director' }`.
 */
export function parseEmployeeRef(employeeRef: string | null | undefined): ParsedEmployeeRef {
  const trimmed = typeof employeeRef === 'string' ? employeeRef.trim() : '';
  if (!trimmed) return { displayName: null, roleLabel: null };

  const parenMatch = trimmed.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  const rawName = (parenMatch ? parenMatch[1] : trimmed).trim();
  const rawParen = parenMatch ? parenMatch[2].trim() : '';

  let displayName = rawName;
  if (rawName.includes(',')) {
    const parts = rawName
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const [last, ...rest] = parts;
      displayName = `${rest.join(' ')} ${last}`;
    } else if (parts.length === 1) {
      displayName = parts[0];
    }
  }

  const cleanedRole = rawParen
    .replace(/^(?:emp(?:loyee)?\s*#?\s*[\w-]+|#\s*\d+)\s*(?:[-:·/]\s*)?/i, '')
    .trim();

  return {
    displayName: displayName || null,
    roleLabel: cleanedRole.length > 0 ? cleanedRole : null,
  };
}

/**
 * Summarizes the programs and support functions a staff member or period group covers
 * so `PeriodCard` renders human-readable pills instead of raw accounting split lines.
 */
export function describeGroupPrograms(
  group: PayrollPeriodGroup,
  programNames: Record<string, string>,
): GroupProgramSummary {
  const seenPrograms = new Set<string>();
  const programPills: string[] = [];

  for (const row of group.rows) {
    if (row.function_type !== 'program' || toNumber(row.allocation_pct) <= 0) continue;
    const pid = row.program_id ? String(row.program_id) : '';
    const label = (pid && programNames[pid]) || 'Program';
    if (!seenPrograms.has(label)) {
      seenPrograms.add(label);
      programPills.push(label);
    }
  }

  const hasMgmt = group.byFunction.management > 0;
  const hasFundraising = group.byFunction.fundraising > 0;

  if (programPills.length === 0) {
    const supportPills: string[] = [];
    if (hasMgmt) supportPills.push('Management');
    if (hasFundraising) supportPills.push('Fundraising');
    return { programPills, supportPills };
  }

  const supportPills: string[] = [];
  if (hasMgmt && hasFundraising) supportPills.push('+ Admin / Fundraising');
  else if (hasMgmt) supportPills.push('+ Admin');
  else if (hasFundraising) supportPills.push('+ Fundraising');

  return { programPills, supportPills };
}

export function groupPayrollPeriods(rows: readonly PayrollAllocationRow[]): PayrollPeriodGroup[] {
  const map = new Map<string, PayrollAllocationRow[]>();
  for (const row of rows) {
    if (row.deleted_at) continue;
    const start = String(row.period_start ?? '').trim();
    const end = String(row.period_end ?? '').trim();
    if (!start || !end) continue;
    const emp = row.employee_ref ? String(row.employee_ref).trim() : null;
    const key = periodKey(start, end, emp);
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }

  const groups: PayrollPeriodGroup[] = [];
  for (const [key, groupRows] of map) {
    const first = groupRows[0];
    const period_start = String(first.period_start);
    const period_end = String(first.period_end);
    const employee_ref = first.employee_ref ? String(first.employee_ref).trim() : null;
    const totalPct = sumAllocationPct(groupRows);
    const byFunction: Record<PayrollFunctionType, number> = {
      program: 0,
      management: 0,
      fundraising: 0,
    };
    let totalGross = 0;
    for (const row of groupRows) {
      const ft = String(row.function_type ?? '') as PayrollFunctionType;
      if (ft in byFunction)
        byFunction[ft] = roundPct(byFunction[ft] + toNumber(row.allocation_pct));
      totalGross += toNumber(row.gross_amount);
    }
    groups.push({
      key,
      period_start,
      period_end,
      employee_ref,
      label: employee_ref
        ? `${period_start} to ${period_end} · ${employee_ref}`
        : `${period_start} to ${period_end}`,
      rows: groupRows,
      totalGross: Math.round(totalGross * 100) / 100,
      totalPct,
      isComplete: isCompleteSplit(totalPct),
      byFunction,
    });
  }

  return groups.sort((a, b) => b.period_start.localeCompare(a.period_start));
}

export type PeriodDraft = {
  period_start: string;
  period_end: string;
  employee_ref: string;
  total_gross: number;
  lines: SplitDraftLine[];
};

export type PeriodDraftError =
  | 'missing_dates'
  | 'bad_range'
  | 'missing_gross'
  | 'empty_splits'
  | 'pct_not_100'
  | 'program_required'
  | 'bad_function';

export function validatePeriodDraft(draft: PeriodDraft): PeriodDraftError | null {
  const start = draft.period_start.trim();
  const end = draft.period_end.trim();
  if (!start || !end) return 'missing_dates';
  if (end < start) return 'bad_range';
  if (!(draft.total_gross > 0)) return 'missing_gross';
  if (!draft.lines.length) return 'empty_splits';
  for (const line of draft.lines) {
    if (!FUNCTION_TYPES.includes(line.function_type)) return 'bad_function';
    if (line.function_type === 'program' && !line.program_id) return 'program_required';
  }
  if (!isCompleteSplit(sumAllocationPct(draft.lines))) return 'pct_not_100';
  return null;
}

export const DRAFT_ERROR_COPY: Record<PeriodDraftError, string> = {
  missing_dates: 'Choose a period start and end.',
  bad_range: 'Period end must be on or after start.',
  missing_gross: 'Enter a gross payroll amount greater than zero.',
  empty_splits: 'Add at least one allocation split.',
  pct_not_100: 'Allocation percentages must sum to 100%.',
  program_required: 'Program splits need a program.',
  bad_function: 'Each split needs a function type.',
};

/** Build insert payloads: each line gets its share of total gross. */
export function buildSplitInserts(draft: PeriodDraft): Array<{
  function_type: PayrollFunctionType;
  program_id: string | null;
  allocation_pct: number;
  gross_amount: number;
  employee_ref: string | null;
  basis: string;
  source_system: string;
}> {
  const total = draft.total_gross;
  const emp = draft.employee_ref.trim() || null;
  return draft.lines.map((line) => {
    const pct = roundPct(toNumber(line.allocation_pct));
    const share = Math.round(((total * pct) / 100) * 100) / 100;
    return {
      function_type: line.function_type,
      program_id: line.function_type === 'program' ? line.program_id : null,
      allocation_pct: pct,
      gross_amount: share,
      employee_ref: emp,
      basis: 'manual',
      source_system: 'mindlight',
    };
  });
}

export function defaultDraftLines(): SplitDraftLine[] {
  return [
    { key: 'line-1', function_type: 'program', program_id: null, allocation_pct: 70 },
    { key: 'line-2', function_type: 'management', program_id: null, allocation_pct: 20 },
    { key: 'line-3', function_type: 'fundraising', program_id: null, allocation_pct: 10 },
  ];
}

export function draftFromGroup(group: PayrollPeriodGroup): PeriodDraft {
  return {
    period_start: group.period_start,
    period_end: group.period_end,
    employee_ref: group.employee_ref ?? '',
    total_gross: group.totalGross,
    lines: group.rows.map((row, i) => ({
      key: String(row.id ?? `line-${i}`),
      function_type: (FUNCTION_TYPES.includes(row.function_type as PayrollFunctionType)
        ? row.function_type
        : 'program') as PayrollFunctionType,
      program_id: row.program_id ? String(row.program_id) : null,
      allocation_pct: toNumber(row.allocation_pct),
    })),
  };
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}
