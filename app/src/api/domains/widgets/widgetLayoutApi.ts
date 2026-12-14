import type { WidgetTab } from '@lib/widgetDescriptorV1';
import { taskBankApi } from '../taskBank';
import { toRows } from '../taskBank/taskBankRows';
import type { TaskBankResult } from '../taskBank';
import {
  currentUserId,
  db,
  dbFailure,
  invalid,
  noRowsTouched,
  shapeFailure,
  signedOut,
} from './widgetDb';
import { LAYOUT_COLUMNS, toWidgetInstall } from './widgetRows';
import { isWidgetLevel, isWidgetTab } from './widgetTypes';
import type { WidgetInstall, WidgetLevel } from './widgetTypes';
import { POSITION_MAX, fail, placeInstall } from './widgetPlacement';
import { seedStarterSet } from './widgetSeed';

/**
 * The widget layout (widget-model.md): one task_installs row per placed widget
 * per org per page, written direct under the RLS of
 * 20261008211931_widget_layout_store.sql, which is the authority. Auto needs an
 * owner, founder, ED or admin seat and the org's own template (insert and
 * update WITH CHECK); another person's widget changes only for such an admin
 * (update USING); task_install_hidden is self-only. A refused update returns
 * no rows and is reported as `forbidden`. Seeding is in widgetSeed.ts.
 */

const LAYOUT_LIST_CAP = 200;
type Result<T> = Promise<TaskBankResult<T>>;

async function listForPage(
  nonprofitId: string,
  tab: WidgetTab,
  pageId: string | null,
): Result<WidgetInstall[]> {
  if (!nonprofitId || !isWidgetTab(tab) || (pageId !== null && !pageId))
    return fail(invalid('An org, a known tab and a valid page are required.'));
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('see widgets'));

  let query = db()
    .from('task_installs')
    .select(LAYOUT_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('tab', tab)
    .is('retired_at', null)
    .is('deleted_at', null);
  query = pageId === null ? query.is('page_id', null) : query.eq('page_id', pageId);
  const installs = await query
    .order('position', { ascending: true, nullsFirst: false })
    .limit(LAYOUT_LIST_CAP);
  if (installs.error) return fail(dbFailure(installs.error, 'Widgets could not be read.'));
  const rows = toRows(installs.data, toWidgetInstall);
  if (!rows) return fail(shapeFailure('widget list'));
  if (rows.length === 0) return { data: [], error: null };

  const hidden = await db()
    .from('task_install_hidden')
    .select('install_id')
    .eq('nonprofit_id', nonprofitId)
    .eq('user_id', userId)
    .in(
      'install_id',
      rows.map((row) => row.id),
    )
    .is('deleted_at', null)
    .limit(LAYOUT_LIST_CAP);
  if (hidden.error) return fail(dbFailure(hidden.error, 'Hidden widgets could not be read.'));
  const hiddenIds = toRows(hidden.data, (raw) => {
    const id = (raw as { install_id?: unknown } | null)?.install_id;
    return typeof id === 'string' ? id : null;
  });
  if (!hiddenIds) return fail(shapeFailure('hidden widget list'));
  return { data: rows.filter((row) => !hiddenIds.includes(row.id)), error: null };
}

function listForTab(nonprofitId: string, tab: WidgetTab): Result<WidgetInstall[]> {
  return listForPage(nonprofitId, tab, null);
}

async function installOnPage(
  nonprofitId: string,
  templateId: string,
  tab: WidgetTab,
  pageId: string | null,
  level: WidgetLevel = 'suggest',
): Result<WidgetInstall> {
  if (!nonprofitId || !templateId || !isWidgetTab(tab) || (pageId !== null && !pageId)) {
    return fail(invalid('An org, a template, a known tab and a valid page are required.'));
  }
  if (!isWidgetLevel(level)) return fail(invalid('Level must be suggest, approve or auto.', level));
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('add a widget'));
  const found = await taskBankApi.getTemplate(templateId);
  if (found.error) return fail(found.error);
  if (!found.data) return fail(invalid('That template is not available to this org.'));
  return placeInstall(
    { nonprofitId, templateId, pinnedVersion: found.data.current_version, tab, pageId, level },
    userId,
  );
}

function install(
  nonprofitId: string,
  templateId: string,
  tab: WidgetTab,
  level: WidgetLevel = 'suggest',
): Result<WidgetInstall> {
  return installOnPage(nonprofitId, templateId, tab, null, level);
}

/** Update one live install; zero rows back means RLS refused or it is gone. */
async function updateInstall(
  installId: string,
  patch: Record<string, unknown>,
  what: string,
): Result<WidgetInstall> {
  if (!installId) return fail(invalid('A widget id is required.'));
  const res = await db()
    .from('task_installs')
    .update(patch)
    .eq('id', installId)
    .is('retired_at', null)
    .select(LAYOUT_COLUMNS)
    .maybeSingle(); // by primary key: one row, or none when RLS refused
  if (res.error) return fail(dbFailure(res.error, `${what} failed.`));
  if (res.data === null) return fail(noRowsTouched(what));
  const row = toWidgetInstall(res.data);
  return row ? { data: row, error: null } : fail(shapeFailure('widget'));
}

function setLevel(installId: string, level: WidgetLevel): Result<WidgetInstall> {
  if (!isWidgetLevel(level)) {
    return Promise.resolve(fail(invalid('Level must be suggest, approve or auto.', String(level))));
  }
  return updateInstall(installId, { level }, 'Changing the level');
}

function keep(installId: string, kept = true): Result<WidgetInstall> {
  return updateInstall(installId, { kept }, 'Keeping the widget');
}

function move(installId: string, position: number): Result<WidgetInstall> {
  if (!Number.isInteger(position) || position < 0 || position > POSITION_MAX) {
    return Promise.resolve(fail(invalid(`Position must be a whole number 0 to ${POSITION_MAX}.`)));
  }
  return updateInstall(installId, { position }, 'Moving the widget');
}

function moveToPage(
  installId: string,
  pageId: string | null,
  position: number,
): Result<WidgetInstall> {
  if (
    (pageId !== null && !pageId) ||
    !Number.isInteger(position) ||
    position < 0 ||
    position > POSITION_MAX
  ) {
    return Promise.resolve(fail(invalid('A valid page and position are required.')));
  }
  return updateInstall(installId, { page_id: pageId, position }, 'Moving the widget');
}

/** Retire, never delete: runs and audit rows keep pointing at it. */
function remove(installId: string): Result<WidgetInstall> {
  return updateInstall(installId, { retired_at: new Date().toISOString() }, 'Removing the widget');
}

async function readInstall(installId: string): Result<WidgetInstall> {
  if (!installId) return fail(invalid('A widget id is required.'));
  const res = await db()
    .from('task_installs')
    .select(LAYOUT_COLUMNS)
    .eq('id', installId)
    .is('retired_at', null)
    .is('deleted_at', null)
    .maybeSingle();
  if (res.error) return fail(dbFailure(res.error, 'The widget could not be read.'));
  if (res.data === null) return fail(invalid('That widget is not on this layout.'));
  const row = toWidgetInstall(res.data);
  return row ? { data: row, error: null } : fail(shapeFailure('widget'));
}

/**
 * Put `templateId` in the old widget's place and retire the old row with
 * replaced_by set. The new row goes in first (replaced_by must point at it);
 * if retiring the old one is refused, the new one is retired again so the tab
 * never shows both. Auto does not carry over: it starts at Approve.
 */
async function replace(installId: string, templateId: string): Result<WidgetInstall> {
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('replace a widget'));
  const old = await readInstall(installId);
  if (old.error || !old.data) return fail(old.error);
  if (old.data.templateId === templateId) return fail(invalid('That is already this widget.'));
  const found = await taskBankApi.getTemplate(templateId);
  if (found.error) return fail(found.error);
  if (!found.data) return fail(invalid('That template is not available to this org.'));

  const placed = await placeInstall(
    {
      nonprofitId: old.data.nonprofitId,
      templateId,
      pinnedVersion: found.data.current_version,
      tab: old.data.tab,
      pageId: old.data.pageId,
      level: old.data.level === 'auto' ? 'approve' : old.data.level,
      position: old.data.position,
    },
    userId,
  );
  if (placed.error || !placed.data) return placed;
  const retired = await updateInstall(
    installId,
    { retired_at: new Date().toISOString(), replaced_by: placed.data.id },
    'Replacing the widget',
  );
  if (retired.error) {
    await remove(placed.data.id);
    return fail(retired.error);
  }
  return placed;
}

/** Hide for me: a per-person row. Hiding twice is not an error. */
async function hideForMe(installId: string): Result<true> {
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('hide a widget'));
  const found = await readInstall(installId);
  if (found.error || !found.data) return fail(found.error);
  const res = await db()
    .from('task_install_hidden')
    .insert({ install_id: installId, nonprofit_id: found.data.nonprofitId, user_id: userId });
  if (res.error && res.error.code !== '23505') {
    return fail(dbFailure(res.error, 'The widget could not be hidden.'));
  }
  return { data: true, error: null };
}

/** Unhide deletes the caller's own row only. Unhiding a visible widget is not an error. */
async function unhide(installId: string): Result<true> {
  if (!installId) return fail(invalid('A widget id is required.'));
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('unhide a widget'));
  const res = await db()
    .from('task_install_hidden')
    .delete()
    .eq('install_id', installId)
    .eq('user_id', userId);
  if (res.error) return fail(dbFailure(res.error, 'The widget could not be unhidden.'));
  return { data: true, error: null };
}

export const widgetLayoutApi = {
  listForTab,
  listForPage,
  install,
  installOnPage,
  setLevel,
  keep,
  replace,
  remove,
  hideForMe,
  unhide,
  move,
  moveToPage,
  seedStarterSet,
};
