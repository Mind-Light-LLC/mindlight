/**
 * Phil usage domain (read-only): recent `phil.turn` (and historical `phil.v3.turn`)
 * audit rows for the workspace Phil-usage detail modal.
 *
 * Every Phil terminal turn writes one `public.audit_logs` row tagged
 * `action = 'phil.turn'` (see `supabase/functions/phil/lib/auditSink.ts`).
 * Rows written after the token-usage slice carry `metadata.tokens`
 * (`{ prompt, completion, total }`), `metadata.model`, and `metadata.tools`
 * (string[]); older rows lack those keys and the UI renders placeholders.
 *
 * RLS: `audit_logs` SELECT is scoped to the caller's own rows
 * (`user_id = auth.uid()`) or the workspaces the caller administers
 * (`nonprofit_admins`), so this read returns exactly what the signed-in member
 * is entitled to see. Read-only: this domain never writes.
 */
import api from '@api/client';

/** One Phil turn audit row, narrowed for the usage modal. */
export interface PhilTurnAuditRow {
  id: string;
  /** ISO timestamp the turn was audited at (`audit_logs.created_at`). */
  createdAt: string;
  /** Audit status sentinel (`CLEARED` / `VETOED` / `FLAGGED`). */
  status: string;
  /** Raw row metadata (skill / tokens / tools / model live here when present). */
  metadata: Record<string, unknown> | null;
}

export type PhilUsageResult<T> = { data: T | null; error: Error | null };

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

/** Canonical and historical Phil turn audit action identifiers. */
export const PHIL_TURN_AUDIT_ACTIONS = ['phil.turn', 'phil.v3.turn'] as const;

function narrowRow(row: Record<string, unknown>): PhilTurnAuditRow {
  const metadata = row.metadata;
  return {
    id: typeof row.id === 'string' ? row.id : String(row.id ?? ''),
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    status: typeof row.status === 'string' ? row.status : '',
    metadata:
      metadata && typeof metadata === 'object' && !Array.isArray(metadata)
        ? (metadata as Record<string, unknown>)
        : null,
  };
}

export const philUsageApi = {
  /**
   * List the workspace's most recent Phil turns (newest first). `limit`
   * defaults to 100 and is clamped to 1..200.
   */
  async listRecentPhilTurns(input: {
    nonprofitId: string;
    limit?: number;
  }): Promise<PhilUsageResult<PhilTurnAuditRow[]>> {
    const limit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(input.limit ?? DEFAULT_LIMIT)));
    try {
      const { data, error } = await api.supabase
        .from('audit_logs')
        .select('id, created_at, status, metadata')
        .eq('nonprofit_id', input.nonprofitId)
        .in('action', [...PHIL_TURN_AUDIT_ACTIONS])
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) {
        return { data: null, error: new Error(error.message ?? 'Failed to load Phil turns') };
      }
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      return { data: rows.map(narrowRow), error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  },
};
