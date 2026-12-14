import api from '@api/client';

/**
 * LOOP HEARTBEAT DOMAIN API (read-only)
 *
 * Backs the Loop health card on the Phil page. Reads the newest `loop:<step>`
 * (platform check) and `loop-ui:<step>` (browser journey) rows from
 * public.prod_truth_heartbeat. This domain never writes.
 *
 * Who can read: RLS policy prod_truth_heartbeat_platform_admin_read_loop
 * (migration 20261202141410) lets a platform admin select `loop%` rows only.
 * Everyone else reads zero rows with no error, so the card is mounted only for
 * platform admins and never treats an empty result as proof of anything but
 * "no runs visible".
 */

/** The newest rows the card is built from. The total says when more exist. */
export const LOOP_HEARTBEAT_LIMIT = 200;

export interface LoopHeartbeatRow {
  id: number;
  probe: string;
  status: string;
  latencyMs: number | null;
  detail: Record<string, unknown>;
  createdAt: string;
}

export interface LoopHeartbeatResult {
  rows: LoopHeartbeatRow[];
  /** Every `loop%` row the viewer can read; null when the count did not come back. */
  total: number | null;
}

interface RawRow {
  id?: unknown;
  probe?: unknown;
  status?: unknown;
  latency_ms?: unknown;
  detail?: unknown;
  created_at?: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Narrows one untyped row; a row without a probe, status or time is dropped. */
export function toLoopHeartbeatRow(raw: RawRow): LoopHeartbeatRow | null {
  const { id, probe, status, latency_ms: latency, detail, created_at: createdAt } = raw;
  if (typeof probe !== 'string' || typeof status !== 'string' || typeof createdAt !== 'string') {
    return null;
  }
  return {
    id: typeof id === 'number' ? id : Number(id),
    probe,
    status,
    latencyMs: typeof latency === 'number' && Number.isFinite(latency) ? latency : null,
    detail: isRecord(detail) ? detail : {},
    createdAt,
  };
}

export const loopHeartbeatApi = {
  /** Newest loop rows first. Throws on a failed read so the card can say it did not load. */
  async listRecent(limit: number = LOOP_HEARTBEAT_LIMIT): Promise<LoopHeartbeatResult> {
    const { data, error, count } = await api.supabase
      .from('prod_truth_heartbeat')
      .select('id, probe, status, latency_ms, detail, created_at', { count: 'exact' })
      .like('probe', 'loop%')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    const rows = ((data ?? []) as RawRow[])
      .map(toLoopHeartbeatRow)
      .filter((row): row is LoopHeartbeatRow => row !== null);
    return { rows, total: typeof count === 'number' ? count : null };
  },
};
