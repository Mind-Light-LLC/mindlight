import {
  stakeholderWorkspacesApi,
  type StakeholderCustomWorkspace,
  type StoreSchemaColumn,
  type WorkspacePage,
  type WorkspaceScopeKind,
  type WorkspaceSourceMode,
} from '@api';
import {
  addCustomWorkspaceToToolkit,
  movePillBetweenGroups,
  updateCustomWorkspaceInToolkit,
  type BaseWorkspaceId,
  type RailGroupTarget,
  type RailToolkitConfig,
} from '../railToolkitLayout';

export const ACTIVE_CUSTOM_WS_META_KEY = 'ml_active_custom_workspace_meta_v1';
export const CUSTOM_WS_META_EVENT = 'ml-custom-workspace-meta-changed';
export const ACTIVE_CUSTOM_WS_KEY = 'ml_active_custom_workspace_v1';

export interface ActiveCustomWorkspaceMeta {
  id: string;
  label: string;
  baseWorkspace: BaseWorkspaceId;
  pageId: string | null;
  iconId: string | null;
  colorId: string | null;
  orgKey: string | null;
}

export function strField(obj: unknown, key: string): string | null {
  if (!obj || typeof obj !== 'object') return null;
  const val = (obj as Record<string, unknown>)[key];
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

export function readOrgMissionSignal(obj: unknown): string | null {
  const parts = [
    strField(obj, 'mission_statement'),
    strField(obj, 'mission'),
    strField(obj, 'tagline'),
    strField(obj, 'description'),
    strField(obj, 'primary_beneficiaries'),
    strField(obj, 'service_area'),
  ].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(' ') : null;
}

export function readStoredActiveCustomId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_CUSTOM_WS_KEY);
    const parsed = raw ? (JSON.parse(raw) as { id?: unknown }) : null;
    return typeof parsed?.id === 'string' && parsed.id.trim() ? parsed.id.trim() : null;
  } catch {
    return null;
  }
}

export function publishCustomWorkspaceMeta(value: ActiveCustomWorkspaceMeta | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) window.localStorage.setItem(ACTIVE_CUSTOM_WS_META_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(ACTIVE_CUSTOM_WS_META_KEY);
    window.dispatchEvent(new CustomEvent(CUSTOM_WS_META_EVENT, { detail: value }));
  } catch {
    /* ignore storage quota errors */
  }
}

export function mergeRemotePagesIntoConfig(
  config: RailToolkitConfig,
  primaryIds: readonly string[],
  moreIds: readonly string[],
  pages: readonly WorkspacePage[],
): RailToolkitConfig {
  let next = config;
  let curPrimary = [...primaryIds];
  let curMore = [...moreIds];
  for (const page of pages) {
    const title = page.title.trim();
    if (!title || !page.id) continue;
    const group: RailGroupTarget = page.railGroup === 'more' ? 'more' : 'primary';
    const existing =
      next.customWorkspaces.find((cw) => cw.pageId === page.id) ??
      next.customWorkspaces.find(
        (cw) =>
          !cw.pageId &&
          cw.baseWorkspace === page.tab &&
          cw.label.toLowerCase() === title.toLowerCase(),
      );
    if (existing) {
      next = updateCustomWorkspaceInToolkit(next, existing.id, {
        label: title,
        pageId: page.id,
        ...(page.iconId !== undefined ? { iconId: page.iconId } : {}),
        ...(page.colorId !== undefined ? { colorId: page.colorId } : {}),
      });
      if (page.railGroup && existing.group !== group) {
        next = movePillBetweenGroups(next, curPrimary, curMore, existing.id, group);
        curPrimary = next.primaryOrder;
        curMore = next.moreOrder;
      }
      continue;
    }
    const added = addCustomWorkspaceToToolkit(next, curPrimary, curMore, {
      label: title,
      baseWorkspace: page.tab,
      group,
      pageId: page.id,
      iconId: page.iconId ?? null,
      colorId: page.colorId ?? null,
    });
    if (added.created) {
      next = added.created ? added.config : next;
      curPrimary =
        next.primaryOrder.length > 0 ? next.primaryOrder : [...curPrimary, added.created.id];
      curMore = next.moreOrder;
    }
  }
  return next;
}

export function mergeStakeholderWorkspacesIntoConfig(
  config: RailToolkitConfig,
  primaryIds: readonly string[],
  moreIds: readonly string[],
  workspaces: readonly StakeholderCustomWorkspace[],
): RailToolkitConfig {
  const pages: WorkspacePage[] = workspaces.map((ws, index) => ({
    id: ws.id,
    nonprofitId: ws.workspaceScopeId,
    tab: 'programs',
    title: ws.label,
    position: ws.sortOrder ?? index,
    pinned: false,
    iconId: ws.iconName || null,
    colorId: ws.colorId || null,
    railGroup: 'primary',
    createdBy: ws.createdBy,
    archivedAt: null,
    createdAt: ws.createdAt,
    updatedAt: ws.updatedAt,
  }));
  return mergeRemotePagesIntoConfig(config, primaryIds, moreIds, pages);
}

export interface CustomWorkspaceCreateExtras {
  sourceMode?: WorkspaceSourceMode;
  schemaColumns?: StoreSchemaColumn[];
  provenanceSummary?: string;
  csvUpload?: {
    fileName: string;
    csvText: string;
  } | null;
}

export async function persistStakeholderCustomWorkspace(params: {
  workspaceScopeId: string;
  scopeKind: WorkspaceScopeKind;
  label: string;
  appearance: { iconId: string; colorId: string };
  extras?: CustomWorkspaceCreateExtras;
}): Promise<StakeholderCustomWorkspace> {
  const { workspaceScopeId, scopeKind, label, appearance, extras } = params;
  const ws = await stakeholderWorkspacesApi.createCustomWorkspace({
    workspaceScopeId,
    scopeKind,
    label,
    iconName: appearance.iconId,
    colorId: appearance.colorId,
    sourceMode: extras?.csvUpload ? 'csv' : (extras?.sourceMode ?? 'describe'),
    schemaColumns: extras?.schemaColumns,
    provenanceSummary:
      extras?.provenanceSummary ??
      (extras?.csvUpload ? `CSV upload: ${extras.csvUpload.fileName}` : 'Workspace record'),
  });
  if (extras?.csvUpload) {
    await stakeholderWorkspacesApi
      .importCsvStoreRows({
        workspace: { id: ws.id, workspaceScopeId: ws.workspaceScopeId },
        csvText: extras.csvUpload.csvText,
        fileName: extras.csvUpload.fileName,
      })
      .catch(() => {});
  }
  return ws;
}
