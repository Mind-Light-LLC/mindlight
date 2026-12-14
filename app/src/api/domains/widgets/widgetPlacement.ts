import type { WidgetTab } from '@lib/widgetDescriptorV1';
import type { TaskBankResult } from '../taskBank';
import { db, dbFailure, shapeFailure } from './widgetDb';
import { LAYOUT_COLUMNS, toWidgetInstall } from './widgetRows';
import type { WidgetInstall, WidgetLevel } from './widgetTypes';

export const POSITION_MAX = 999;

type Result<T> = Promise<TaskBankResult<T>>;

export function fail<T>(error: TaskBankResult<T>['error']): TaskBankResult<T> {
  return { data: null, error };
}

/** The next free slot on a page: one past the highest live position. */
async function nextPosition(
  nonprofitId: string,
  tab: WidgetTab,
  pageId: string | null,
): Result<number> {
  let query = db()
    .from('task_installs')
    .select('position')
    .eq('nonprofit_id', nonprofitId)
    .eq('tab', tab)
    .is('retired_at', null)
    .is('deleted_at', null);
  query = pageId === null ? query.is('page_id', null) : query.eq('page_id', pageId);
  const res = await query.order('position', { ascending: false, nullsFirst: false }).limit(1);
  if (res.error) return fail(dbFailure(res.error, 'The layout could not be read.'));
  const top = Array.isArray(res.data)
    ? (res.data[0] as { position?: unknown } | undefined)
    : undefined;
  const last = typeof top?.position === 'number' ? top.position : -1;
  return { data: Math.min(last + 1, POSITION_MAX), error: null };
}

export interface PlaceInstallInput {
  nonprofitId: string;
  templateId: string;
  pinnedVersion: number;
  tab: WidgetTab;
  pageId?: string | null;
  level: WidgetLevel;
  position?: number | null;
  schedule?: string | null;
}

export async function placeInstall(
  input: PlaceInstallInput,
  userId: string,
): Result<WidgetInstall> {
  let position = input.position ?? null;
  if (position === null) {
    const next = await nextPosition(input.nonprofitId, input.tab, input.pageId ?? null);
    if (next.error || next.data === null) return fail(next.error);
    position = next.data;
  }
  const res = await db()
    .from('task_installs')
    .insert({
      nonprofit_id: input.nonprofitId,
      template_id: input.templateId,
      pinned_version: input.pinnedVersion,
      level: input.level,
      tab: input.tab,
      page_id: input.pageId ?? null,
      position,
      schedule: input.schedule ?? null,
      installed_by: userId,
      added_by: userId,
    })
    .select(LAYOUT_COLUMNS)
    .single();
  if (res.error) return fail(dbFailure(res.error, 'The widget could not be added.'));
  const row = toWidgetInstall(res.data);
  return row ? { data: row, error: null } : fail(shapeFailure('new widget'));
}
