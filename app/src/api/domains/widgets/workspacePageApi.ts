import { TaskBankError } from '../taskBank';
import type { TaskBankResult } from '../taskBank';
import { toRows } from '../taskBank/taskBankRows';
import { currentUserId, db, dbFailure, invalid, shapeFailure, signedOut } from './widgetDb';
import { POSITION_MAX, fail } from './widgetPlacement';
import { PAGE_COLUMNS, PAGE_STYLE_COLUMNS, toWorkspacePage } from './workspacePageRows';
import { isWorkspacePageTab, isWorkspaceRailGroup } from './widgetTypes';
import type { WorkspacePage, WorkspacePageAppearanceInput, WorkspacePageTab } from './widgetTypes';

type Result<T> = Promise<TaskBankResult<T>>;
const PAGE_LIST_CAP = 1000;

function validTitle(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const title = value.trim();
  return title.length >= 1 && title.length <= 80 ? title : null;
}

function validBoundedToken(value: unknown, maxLen: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length <= maxLen ? trimmed : undefined;
}

function isMissingStyleColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42703' || error.code === 'PGRST204') return true;
  const msg = String(error.message ?? '').toLowerCase();
  return msg.includes('icon_id') || msg.includes('color_id') || msg.includes('rail_group');
}

function parseAppearancePatch(appearance: WorkspacePageAppearanceInput | undefined): {
  patch: Record<string, unknown>;
  errorMessage: string | null;
} {
  if (!appearance) return { patch: {}, errorMessage: null };
  const patch: Record<string, unknown> = {};
  if ('iconId' in appearance) {
    if (
      appearance.iconId !== null &&
      appearance.iconId !== undefined &&
      typeof appearance.iconId !== 'string'
    ) {
      return { patch, errorMessage: 'Icon id must be a string up to 64 characters or null.' };
    }
    const iconId = validBoundedToken(appearance.iconId, 64);
    if (appearance.iconId !== undefined && iconId === undefined) {
      return { patch, errorMessage: 'Icon id must be 1 to 64 characters or null.' };
    }
    if (iconId !== undefined) patch.icon_id = iconId;
  }
  if ('colorId' in appearance) {
    if (
      appearance.colorId !== null &&
      appearance.colorId !== undefined &&
      typeof appearance.colorId !== 'string'
    ) {
      return { patch, errorMessage: 'Color id must be a string up to 32 characters or null.' };
    }
    const colorId = validBoundedToken(appearance.colorId, 32);
    if (appearance.colorId !== undefined && colorId === undefined) {
      return { patch, errorMessage: 'Color id must be 1 to 32 characters or null.' };
    }
    if (colorId !== undefined) patch.color_id = colorId;
  }
  if ('railGroup' in appearance && appearance.railGroup !== undefined) {
    if (!isWorkspaceRailGroup(appearance.railGroup)) {
      return { patch, errorMessage: 'Rail group must be primary or more.' };
    }
    patch.rail_group = appearance.railGroup;
  }
  return { patch, errorMessage: null };
}

async function list(nonprofitId: string, tab: WorkspacePageTab): Result<WorkspacePage[]> {
  if (!nonprofitId || !isWorkspacePageTab(tab)) {
    return fail(invalid('An org and a known workspace are required.'));
  }
  if (!(await currentUserId())) return fail(signedOut('see workspace pages'));
  let res = await db()
    .from('workspace_pages')
    .select(PAGE_STYLE_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('workspace_tab', tab)
    .is('archived_at', null)
    .is('deleted_at', null)
    .order('pinned', { ascending: false })
    .order('position', { ascending: true })
    .limit(PAGE_LIST_CAP);
  if (isMissingStyleColumnError(res.error)) {
    res = await db()
      .from('workspace_pages')
      .select(PAGE_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .eq('workspace_tab', tab)
      .is('archived_at', null)
      .is('deleted_at', null)
      .order('pinned', { ascending: false })
      .order('position', { ascending: true })
      .limit(PAGE_LIST_CAP);
  }
  if (res.error) return fail(dbFailure(res.error, 'Workspace pages could not be read.'));
  const pages = toRows(res.data, toWorkspacePage);
  return pages ? { data: pages, error: null } : fail(shapeFailure('workspace page list'));
}

async function create(
  nonprofitId: string,
  tab: WorkspacePageTab,
  titleInput: string,
  appearance?: WorkspacePageAppearanceInput,
): Result<WorkspacePage> {
  const title = validTitle(titleInput);
  if (!nonprofitId || !isWorkspacePageTab(tab) || !title) {
    return fail(
      invalid('An org, a known workspace and a title of 1 to 80 characters are required.'),
    );
  }
  const parsedAppearance = parseAppearancePatch(appearance);
  if (parsedAppearance.errorMessage) return fail(invalid(parsedAppearance.errorMessage));
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('create a workspace page'));
  const top = await db()
    .from('workspace_pages')
    .select('position')
    .eq('nonprofit_id', nonprofitId)
    .eq('workspace_tab', tab)
    .is('archived_at', null)
    .is('deleted_at', null)
    .order('position', { ascending: false })
    .limit(1);
  if (top.error) return fail(dbFailure(top.error, 'The page order could not be read.'));
  const rows = toRows(top.data, (raw) => {
    const position = (raw as { position?: unknown } | null)?.position;
    return typeof position === 'number' && Number.isInteger(position) ? position : null;
  });
  if (!rows) return fail(shapeFailure('page order'));
  if (rows.length && rows[0] >= POSITION_MAX) {
    return fail(invalid('This workspace has reached its page position limit.'));
  }
  const basePayload: Record<string, unknown> = {
    nonprofit_id: nonprofitId,
    workspace_tab: tab,
    title,
    position: rows.length ? rows[0] + 1 : 0,
    created_by: userId,
  };
  const hasAppearance = Object.keys(parsedAppearance.patch).length > 0;
  const fullPayload = hasAppearance ? { ...basePayload, ...parsedAppearance.patch } : basePayload;
  let res = await db()
    .from('workspace_pages')
    .insert(fullPayload)
    .select(hasAppearance ? PAGE_STYLE_COLUMNS : PAGE_COLUMNS)
    .single();
  if (hasAppearance && isMissingStyleColumnError(res.error)) {
    res = await db().from('workspace_pages').insert(basePayload).select(PAGE_COLUMNS).single();
  }
  if (res.error) return fail(dbFailure(res.error, 'The page could not be created.'));
  const page = toWorkspacePage(res.data);
  return page ? { data: page, error: null } : fail(shapeFailure('new workspace page'));
}

async function update(
  pageId: string,
  patch: Record<string, unknown>,
  action: string,
  selectColumns: string = PAGE_COLUMNS,
): Result<WorkspacePage> {
  if (!pageId) return fail(invalid('A page id is required.'));
  if (!(await currentUserId())) return fail(signedOut(action.toLowerCase()));
  const res = await db()
    .from('workspace_pages')
    .update(patch)
    .eq('id', pageId)
    .is('archived_at', null)
    .is('deleted_at', null)
    .select(selectColumns)
    .maybeSingle();
  if (res.error) return fail(dbFailure(res.error, `${action} failed.`));
  if (res.data === null) {
    return fail(
      new TaskBankError(
        `${action} was refused: this page is unavailable or requires its creator or an org admin.`,
        'forbidden',
      ),
    );
  }
  const page = toWorkspacePage(res.data);
  return page ? { data: page, error: null } : fail(shapeFailure('workspace page'));
}

function rename(pageId: string, titleInput: string): Result<WorkspacePage> {
  const title = validTitle(titleInput);
  return title
    ? update(pageId, { title }, 'Renaming the page')
    : Promise.resolve(fail(invalid('A title of 1 to 80 characters is required.')));
}

function move(pageId: string, position: number): Result<WorkspacePage> {
  if (!Number.isInteger(position) || position < 0 || position > POSITION_MAX) {
    return Promise.resolve(fail(invalid(`Position must be a whole number 0 to ${POSITION_MAX}.`)));
  }
  return update(pageId, { position }, 'Moving the page');
}

function pin(pageId: string, pinned: boolean): Result<WorkspacePage> {
  if (typeof pinned !== 'boolean') {
    return Promise.resolve(fail(invalid('Pinned must be true or false.')));
  }
  return update(pageId, { pinned }, 'Pinning the page');
}

function archive(pageId: string): Result<WorkspacePage> {
  return update(pageId, { archived_at: new Date().toISOString() }, 'Archiving the page');
}

function updateAppearance(
  pageId: string,
  appearance: WorkspacePageAppearanceInput,
): Result<WorkspacePage> {
  const parsed = parseAppearancePatch(appearance);
  if (parsed.errorMessage) return Promise.resolve(fail(invalid(parsed.errorMessage)));
  if (Object.keys(parsed.patch).length === 0) {
    return Promise.resolve(
      fail(invalid('At least one appearance field (iconId, colorId or railGroup) is required.')),
    );
  }
  return update(pageId, parsed.patch, 'Updating the workspace appearance', PAGE_STYLE_COLUMNS);
}

export const workspacePageApi = {
  list,
  create,
  rename,
  move,
  pin,
  archive,
  updateAppearance,
};
