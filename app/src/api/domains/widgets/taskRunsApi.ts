import { taskBankApi } from '../taskBank';
import type { TaskBankResult } from '../taskBank';
import { db, dbFailure, invalid, shapeFailure } from './widgetDb';
import { RUN_COLUMNS, toRunSummary } from './widgetRows';
import type { WidgetRunSummary } from './widgetTypes';

/** Task runs as the grid reads them. Read-only: the runtime writes runs. */

const MAX_INSTALLS_PER_READ = 100;

/** Newest run per widget (null if none). One limit-1 query each, so none is crowded out. */
async function latestForInstalls(
  installIds: readonly string[],
): Promise<TaskBankResult<Record<string, WidgetRunSummary | null>>> {
  const ids = [...new Set(installIds.filter((id) => typeof id === 'string' && id.length > 0))];
  if (ids.length > MAX_INSTALLS_PER_READ) {
    return {
      data: null,
      error: invalid(`At most ${MAX_INSTALLS_PER_READ} widgets per read.`, String(ids.length)),
    };
  }
  const results = await Promise.all(
    ids.map((id) =>
      db()
        .from('task_runs')
        .select(RUN_COLUMNS)
        .eq('install_id', id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(1),
    ),
  );
  const latest: Record<string, WidgetRunSummary | null> = {};
  for (const [index, res] of results.entries()) {
    if (res.error) return { data: null, error: dbFailure(res.error, 'Runs could not be read.') };
    if (!Array.isArray(res.data)) return { data: null, error: shapeFailure('run list') };
    const raw: unknown = res.data[0];
    if (raw === undefined) {
      latest[ids[index]] = null;
      continue;
    }
    const run = toRunSummary(raw);
    if (!run) return { data: null, error: shapeFailure('run') };
    latest[ids[index]] = run;
  }
  return { data: latest, error: null };
}

/** Counted units this UTC month (counted = delivered at Approve or Auto, computed by the DB). */
function monthlyCountedUnits(
  nonprofitId: string,
  now: Date = new Date(),
): Promise<TaskBankResult<number>> {
  return taskBankApi.getMonthlyUsedUnits(nonprofitId, now);
}

export const taskRunsApi = { latestForInstalls, monthlyCountedUnits };
