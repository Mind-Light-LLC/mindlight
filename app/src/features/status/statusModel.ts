/**
 * Pure derivations for the public status page. No fetching, no React, so the
 * rules about what counts as "up" are testable on their own.
 */
import { semantic, ink } from '@/styles/palette';
import { utcDateOnly } from '@lib/orgLocalDate';
import type {
  ComponentStatus,
  StatusCheck,
  StatusIncident,
  StatusUptimeDay,
} from '@api/domains/statusPublic';

export type StatusTone = {
  label: string;
  color: string;
};

/**
 * `unknown` is deliberately grey rather than green. A component we could not
 * measure is not a component we found healthy, and colouring it green is the
 * exact false-green this page exists to avoid.
 */
export const STATUS_TONE: Record<ComponentStatus, StatusTone> = {
  operational: { label: 'Operational', color: semantic.successDeep },
  degraded: { label: 'Degraded', color: semantic.warningDeep },
  outage: { label: 'Outage', color: semantic.dangerDeep },
  unknown: { label: 'Not measured', color: ink[400] },
};

const SEVERITY_RANK: Record<ComponentStatus, number> = {
  operational: 0,
  unknown: 1,
  degraded: 2,
  outage: 3,
};

/**
 * The banner reports the worst component, not an average. An average lets one
 * broken thing hide behind four working ones, which is how a status page ends
 * up saying "all systems operational" during an outage.
 */
export function overallStatus(checks: StatusCheck[]): ComponentStatus {
  if (checks.length === 0) return 'unknown';
  return checks.reduce<ComponentStatus>((worst, check) => {
    return SEVERITY_RANK[check.status] > SEVERITY_RANK[worst] ? check.status : worst;
  }, 'operational');
}

export function overallHeadline(status: ComponentStatus): string {
  if (status === 'operational') return 'All systems operational';
  if (status === 'degraded') return 'Degraded performance';
  if (status === 'outage') return 'Service disruption';
  return 'Status partially unknown';
}

export type UptimeCell = {
  day: string;
  /** Null means never sampled: rendered as a gap, never as a good day. */
  uptimePct: number | null;
  sampleCount: number;
};

function isoDay(date: Date): string {
  return utcDateOnly(date);
}

/**
 * Builds a dense day-by-day series so a gap in sampling renders as a gap.
 * Sparse data plotted densely would silently close its own holes. `now` is
 * the last day of the window; production leaves it on the real clock.
 */
export function uptimeSeries(
  rows: StatusUptimeDay[],
  componentSlug: string,
  days: number,
  now: Date = new Date(),
): UptimeCell[] {
  const bySlug = new Map<string, StatusUptimeDay>();
  for (const row of rows) {
    if (row.component_slug === componentSlug) bySlug.set(row.day, row);
  }

  const cells: UptimeCell[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - offset);
    const key = isoDay(date);
    const row = bySlug.get(key);
    cells.push({
      day: key,
      uptimePct: row?.uptime_pct ?? null,
      sampleCount: row?.sample_count ?? 0,
    });
  }
  return cells;
}

/**
 * Average over measured days only. Returns null when nothing was measured,
 * so the caller prints "not enough data" instead of a fabricated percentage.
 */
export function windowUptime(cells: UptimeCell[]): number | null {
  const measured = cells.filter((cell) => cell.uptimePct !== null);
  if (measured.length === 0) return null;
  const total = measured.reduce((sum, cell) => sum + (cell.uptimePct ?? 0), 0);
  return Math.round((total / measured.length) * 100) / 100;
}

export function uptimeCellColor(cell: UptimeCell): string {
  if (cell.uptimePct === null) return ink[300];
  if (cell.uptimePct >= 99.5) return semantic.successDeep;
  if (cell.uptimePct >= 95) return semantic.warningDeep;
  return semantic.dangerDeep;
}

export function formatUptime(value: number | null): string {
  return value === null ? 'Not enough data' : `${value.toFixed(2)}%`;
}

export const SEVERITY_LABEL: Record<StatusIncident['severity'], string> = {
  maintenance: 'Maintenance',
  degraded: 'Degraded',
  partial_outage: 'Partial outage',
  major_outage: 'Major outage',
};

export const INCIDENT_STATUS_LABEL: Record<StatusIncident['status'], string> = {
  investigating: 'Investigating',
  identified: 'Identified',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
};

export function checkBySlug(checks: StatusCheck[]): Map<string, StatusCheck> {
  return new Map(checks.map((check) => [check.slug, check]));
}
