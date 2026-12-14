import type { AllocationRowLike, GrantRecordLike, ReportPeriod } from './reportSourceTypes';
import { utcDateOnly } from '@lib/orgLocalDate';

export function validDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && utcDateOnly(new Date(time)) === value;
}
export function validPeriod(period: ReportPeriod): boolean {
  return validDate(period.start) && validDate(period.end) && period.start <= period.end;
}
export function inPeriod(date: string | null | undefined, period: ReportPeriod): boolean {
  return validPeriod(period) && validDate(date) && date >= period.start && date <= period.end;
}
export function derivePeriod(
  grant: GrantRecordLike | null,
  _allocations: readonly AllocationRowLike[],
): ReportPeriod {
  const own = {
    start: grant?.project_period_start ?? null,
    end: grant?.project_period_end ?? null,
  };
  if (validPeriod(own)) return own;
  return { start: null, end: null };
}
export function fundedProgramIds(allocations: readonly AllocationRowLike[]): string[] {
  return [
    ...new Set(
      allocations.filter((a) => a.status === 'approved' && a.program_id).map((a) => a.program_id),
    ),
  ];
}
export function allocationCoversDate(allocation: AllocationRowLike, date: string): boolean {
  const start = allocation.time_window_start;
  const end = allocation.time_window_end;
  return (
    (!start || (validDate(start) && date >= start)) && (!end || (validDate(end) && date <= end))
  );
}
export function measurementPeriod(value: string | null): ReportPeriod | null {
  const match = value?.match(/^([[(])"?(\d{4}-\d{2}-\d{2})"?,"?(\d{4}-\d{2}-\d{2})"?([\])])$/);
  if (!match || !validDate(match[2]) || !validDate(match[3])) return null;
  const shift = (date: string, days: number) =>
    utcDateOnly(new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000));
  const period = {
    start: shift(match[2], match[1] === '(' ? 1 : 0),
    end: shift(match[3], match[4] === ')' ? -1 : 0),
  };
  return validPeriod(period) ? period : null;
}

export function uniqueSourceRows<T extends { id: string }>(
  rows: readonly T[],
  relevant: (row: T) => boolean = () => true,
): { rows: T[]; conflicts: boolean } {
  const unique = new Map<string, T>();
  const conflicts = new Set<string>();
  const relevantIds = new Set(rows.filter(relevant).map((row) => row.id));
  for (const row of rows) {
    const previous = unique.get(row.id);
    if (previous && JSON.stringify(previous) !== JSON.stringify(row)) conflicts.add(row.id);
    unique.set(row.id, row);
  }
  return {
    rows: [...unique.values()].filter((row) => relevant(row) && !conflicts.has(row.id)),
    conflicts: [...conflicts].some((id) => relevantIds.has(id)),
  };
}
