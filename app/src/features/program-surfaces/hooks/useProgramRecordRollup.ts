import { useCallback, useEffect, useMemo, useState } from 'react';

import { listRecordsForProgram, type ProgramSurfaceRecord } from '@api';

/**
 * Everything a program's tools have captured, aggregated for the surfaces above
 * them.
 *
 * `useProgramSurfaceRecords` answers "what is in this tool", which is all a
 * module renderer needs. Nothing answered "what has this program captured", so
 * the metric row, the Records section and the tools card each had no way to see
 * rows a tool was collecting three inches away: a program could log 128
 * deliveries and still render "People served: not recorded yet".
 *
 * One query, grouped here. Aggregates are precomputed per module type rather
 * than exposed as callbacks, so a consumer can `useMemo` on the rollup without
 * every render producing new function identities.
 */

export interface ProgramModuleRollup {
  moduleId: string;
  moduleType: string;
  count: number;
  /** ISO timestamp of the most recent row, or null when the tool is unused. */
  lastCapturedAt: string | null;
}

export interface ProgramTypeRollup {
  count: number;
  /** Sum of every numeric field seen on this type's rows, keyed by field. */
  sums: Record<string, number>;
  /** Distinct non-empty values per field, keyed by field. */
  distinct: Record<string, number>;
}

export interface ProgramRecordRollup {
  total: number;
  lastCapturedAt: string | null;
  byModule: ProgramModuleRollup[];
  byType: Record<string, ProgramTypeRollup>;
  /** The most recent rows across every tool, newest first. */
  recent: ProgramSurfaceRecord[];
}

export const EMPTY_ROLLUP: ProgramRecordRollup = {
  total: 0,
  lastCapturedAt: null,
  byModule: [],
  byType: {},
  recent: [],
};

const RECENT_LIMIT = 8;

function numeric(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function buildProgramRecordRollup(records: ProgramSurfaceRecord[]): ProgramRecordRollup {
  if (records.length === 0) return EMPTY_ROLLUP;

  const byModule = new Map<string, ProgramModuleRollup>();
  const byType: Record<string, ProgramTypeRollup> = {};
  const distinctSeen: Record<string, Record<string, Set<string>>> = {};
  let lastCapturedAt: string | null = null;

  for (const row of records) {
    const created = typeof row.created_at === 'string' ? row.created_at : null;
    if (created && (!lastCapturedAt || created > lastCapturedAt)) lastCapturedAt = created;

    const mod = byModule.get(row.module_id);
    if (mod) {
      mod.count += 1;
      if (created && (!mod.lastCapturedAt || created > mod.lastCapturedAt)) {
        mod.lastCapturedAt = created;
      }
    } else {
      byModule.set(row.module_id, {
        moduleId: row.module_id,
        moduleType: row.module_type,
        count: 1,
        lastCapturedAt: created,
      });
    }

    const type = row.module_type;
    const agg = (byType[type] ??= { count: 0, sums: {}, distinct: {} });
    const seen = (distinctSeen[type] ??= {});
    agg.count += 1;

    const data = row.data && typeof row.data === 'object' ? row.data : {};
    for (const [field, value] of Object.entries(data)) {
      const n = numeric(value);
      if (n !== null) agg.sums[field] = (agg.sums[field] ?? 0) + n;
      if (typeof value === 'string' && value.trim() !== '') {
        (seen[field] ??= new Set<string>()).add(value.trim().toLowerCase());
      }
    }
  }

  for (const [type, fields] of Object.entries(distinctSeen)) {
    for (const [field, set] of Object.entries(fields)) {
      byType[type].distinct[field] = set.size;
    }
  }

  const recent = [...records]
    .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
    .slice(0, RECENT_LIMIT);

  return {
    total: records.length,
    lastCapturedAt,
    byModule: [...byModule.values()],
    byType,
    recent,
  };
}

export interface UseProgramRecordRollupResult {
  rollup: ProgramRecordRollup;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useProgramRecordRollup(programId: string): UseProgramRecordRollupResult {
  const [records, setRecords] = useState<ProgramSurfaceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!programId) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await listRecordsForProgram(programId);
    if (res.error) {
      setError(res.error.message);
      setRecords([]);
    } else {
      setError(null);
      setRecords(res.data);
    }
    setLoading(false);
  }, [programId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const rollup = useMemo(() => buildProgramRecordRollup(records), [records]);
  return { rollup, loading, error, refetch };
}
