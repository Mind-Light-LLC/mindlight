/**
 * Grant allocation end-date read for Funded through (`funding`, maps/programs.md).
 * Queries `v_grant_allocation_coverage` once and folds approved vs proposed allocations.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@api';
import type { ProgramsReadState } from '../../data/programsPageData';

type FilterQuery = {
  select: (cols: string) => FilterQuery;
  eq: (col: string, value: unknown) => FilterQuery;
};

export interface AllocationWindowProgram {
  approvedCount: number;
  proposedCount: number;
  approvedAmount: number;
  latestEnd: string | null;
  latestEndMs: number | null;
  grantName: string | null;
}

export interface AllocationWindows {
  byProgram: Readonly<Record<string, AllocationWindowProgram>>;
  totalApproved: number;
  totalProposed: number;
}

export interface AllocationWindowsRead {
  state: ProgramsReadState;
  windows: AllocationWindows | null;
  retry: () => void;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMAT_UTC = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export const allocationWindowsKey = (id: string) =>
  ['programs', 'cards', 'allocation-windows', id] as const;

function parseUtcEnd(raw: unknown): { ms: number; label: string } | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const m = ISO_DATE_RE.exec(raw.trim());
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
      ? { ms: dt.getTime(), label: FORMAT_UTC.format(dt) }
      : null;
  }
  const parsed = Date.parse(raw.trim());
  if (!Number.isFinite(parsed)) return null;
  const dt = new Date(parsed);
  const day = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  return { ms: day.getTime(), label: FORMAT_UTC.format(day) };
}

export function allocationWindowsOf(rows: unknown): AllocationWindows | null {
  if (!Array.isArray(rows)) return null;
  const byProgram: Record<string, AllocationWindowProgram> = {};
  let totalApproved = 0;
  let totalProposed = 0;
  for (const raw of rows) {
    if (typeof raw !== 'object' || raw === null) continue;
    const row = raw as Record<string, unknown>;
    const id = typeof row.program_id === 'string' ? row.program_id.trim() : '';
    const status = typeof row.status === 'string' ? row.status.trim().toLowerCase() : '';
    if (!id || (status !== 'approved' && status !== 'proposed')) continue;
    const cur = byProgram[id] ?? {
      approvedCount: 0,
      proposedCount: 0,
      approvedAmount: 0,
      latestEnd: null,
      latestEndMs: null,
      grantName: null,
    };
    if (status === 'proposed') {
      cur.proposedCount += 1;
      totalProposed += 1;
    } else {
      const n = Number(row.allocated_amount);
      cur.approvedCount += 1;
      cur.approvedAmount += Number.isFinite(n) && n > 0 ? n : 0;
      totalApproved += 1;
      const end = parseUtcEnd(row.time_window_end);
      if (end && (cur.latestEndMs === null || end.ms >= cur.latestEndMs)) {
        cur.latestEndMs = end.ms;
        cur.latestEnd = end.label;
        const g = typeof row.grant_name === 'string' ? row.grant_name.trim() : '';
        cur.grantName = g || null;
      }
    }
    byProgram[id] = cur;
  }
  return { byProgram, totalApproved, totalProposed };
}

export async function fetchAllocationWindows(nonprofitId: string): Promise<AllocationWindows> {
  const cols = 'program_id, grant_name, allocated_amount, time_window_end, status';
  const res = await api.query('v_grant_allocation_coverage', (q) =>
    (q as FilterQuery).select(cols).eq('nonprofit_id', nonprofitId),
  );
  if (res.error) throw new Error('Grant allocations could not be read.');
  const windows = allocationWindowsOf(res.data);
  if (!windows) throw new Error('Grant allocations came back in an unreadable shape.');
  return windows;
}

export function useAllocationWindows(nonprofitId: string): AllocationWindowsRead {
  const q = useQuery({
    queryKey: allocationWindowsKey(nonprofitId),
    queryFn: () => fetchAllocationWindows(nonprofitId),
    enabled: nonprofitId !== '',
    staleTime: 60_000,
    retry: false,
  });
  const state = q.isError ? 'failed' : q.isPending ? 'loading' : 'ready';
  return { state, windows: q.data ?? null, retry: () => void q.refetch() };
}

export function useRereadAllocationWindows(nonprofitId: string): () => void {
  const client = useQueryClient();
  return useCallback(
    () => void client.invalidateQueries({ queryKey: allocationWindowsKey(nonprofitId) }),
    [client, nonprofitId],
  );
}
