/**
 * Synchronizes per-organization and per-stakeholder-scope custom workspaces in
 * the side rail with Supabase (`workspacePageApi` when `orgId` is set, and
 * `stakeholderWorkspacesApi` when `orgId` is null and `workspaceScopeId` is set).
 */
import { useCallback, useEffect, useRef } from 'react';
import { stakeholderWorkspacesApi, workspacePageApi, type WorkspaceScopeKind } from '@api';
import type {
  BaseWorkspaceId,
  RailCustomWorkspace,
  RailGroupTarget,
  RailToolkitConfig,
} from '../railToolkitLayout';
import {
  ACTIVE_CUSTOM_WS_META_KEY,
  CUSTOM_WS_META_EVENT,
  mergeRemotePagesIntoConfig,
  mergeStakeholderWorkspacesIntoConfig,
  persistStakeholderCustomWorkspace,
  publishCustomWorkspaceMeta,
  readOrgMissionSignal,
  readStoredActiveCustomId,
  strField,
  type ActiveCustomWorkspaceMeta,
  type CustomWorkspaceCreateExtras,
} from './stakeholderWorkspaceSyncHelpers';

export {
  ACTIVE_CUSTOM_WS_META_KEY,
  CUSTOM_WS_META_EVENT,
  mergeRemotePagesIntoConfig,
  mergeStakeholderWorkspacesIntoConfig,
  publishCustomWorkspaceMeta,
  readOrgMissionSignal,
  strField,
  type ActiveCustomWorkspaceMeta,
  type CustomWorkspaceCreateExtras,
};

type WsPatch = {
  label?: string;
  iconId?: string | null;
  colorId?: string | null;
  pageId?: string | null;
};

export interface ToolkitSyncHandle {
  config: RailToolkitConfig;
  primary: ReadonlyArray<{ id: string }>;
  more: ReadonlyArray<{ id: string }>;
  selectedCustomId: string | null;
  setSelectedCustomId: (id: string | null) => void;
  addCustomWorkspace: (
    input: WsPatch & { label: string; baseWorkspace: BaseWorkspaceId; group: RailGroupTarget },
  ) => RailCustomWorkspace | null;
  updateCustomWorkspace: (customId: string, patch: WsPatch) => RailCustomWorkspace | null;
  moveBetweenGroups: (pillId: string, targetGroup: RailGroupTarget) => void;
  removeCustomWorkspace: (customId: string) => void;
  replaceConfig: (next: RailToolkitConfig) => void;
}

export function useSyncedCustomWorkspaces({
  orgId,
  workspaceScopeId = null,
  scopeKind = 'principal',
  rootTab,
  toolkit,
  onPublishLegacy,
  setActiveTab,
}: {
  orgId: string | null;
  workspaceScopeId?: string | null;
  scopeKind?: WorkspaceScopeKind | 'none';
  rootTab?: string;
  toolkit: ToolkitSyncHandle;
  onPublishLegacy: (value: { id: string; label: string } | null) => void;
  setActiveTab: (tab: string) => void;
}) {
  const latestRef = useRef(toolkit);
  latestRef.current = toolkit;
  const prevRootTabRef = useRef(rootTab);
  const stakeholderScopeId = !orgId && workspaceScopeId?.trim() ? workspaceScopeId.trim() : null;
  const effectiveOrgKey = orgId ?? stakeholderScopeId ?? null;

  const toMeta = useCallback(
    (cw: RailCustomWorkspace): ActiveCustomWorkspaceMeta => ({
      id: cw.id,
      label: cw.label,
      baseWorkspace: cw.baseWorkspace,
      pageId: cw.pageId ?? null,
      iconId: cw.iconId ?? null,
      colorId: cw.colorId ?? null,
      orgKey: effectiveOrgKey,
    }),
    [effectiveOrgKey],
  );

  useEffect(() => {
    if (!rootTab) return;
    const prevRoot = prevRootTabRef.current;
    prevRootTabRef.current = rootTab;
    const tk = latestRef.current;
    if (prevRoot === 'programs' && rootTab !== 'programs') {
      if (tk.selectedCustomId !== null) tk.setSelectedCustomId(null);
      publishCustomWorkspaceMeta(null);
      onPublishLegacy(null);
      return;
    }
    if (rootTab !== 'programs' || tk.selectedCustomId !== null) return;
    const storedId = readStoredActiveCustomId();
    const matched = storedId
      ? tk.config.customWorkspaces.find((cw) => cw.id === storedId)
      : undefined;
    if (matched) {
      tk.setSelectedCustomId(matched.id);
      publishCustomWorkspaceMeta(toMeta(matched));
    }
  }, [onPublishLegacy, rootTab, toMeta, toolkit.config.customWorkspaces, toolkit.selectedCustomId]);

  useEffect(() => {
    if (!orgId && !stakeholderScopeId) return undefined;
    let cancelled = false;
    const applyMerged = (mergeFn: (tk: ToolkitSyncHandle) => RailToolkitConfig | null) => {
      if (cancelled) return;
      const tk = latestRef.current;
      const merged = mergeFn(tk);
      if (!merged) return;
      tk.replaceConfig(merged);
      const active = tk.selectedCustomId
        ? merged.customWorkspaces.find((cw) => cw.id === tk.selectedCustomId)
        : undefined;
      if (active) publishCustomWorkspaceMeta(toMeta(active));
    };
    const syncRemote = () => {
      if (orgId) {
        void workspacePageApi
          .list(orgId, 'programs')
          .then((res) =>
            applyMerged((tk) =>
              res.data?.length
                ? mergeRemotePagesIntoConfig(
                    tk.config,
                    tk.primary.map((p) => p.id),
                    tk.more.map((p) => p.id),
                    res.data,
                  )
                : null,
            ),
          )
          .catch(() => {});
      } else if (stakeholderScopeId) {
        void stakeholderWorkspacesApi
          .listCustomWorkspaces(stakeholderScopeId)
          .then((rows) =>
            applyMerged((tk) =>
              rows.length
                ? mergeStakeholderWorkspacesIntoConfig(
                    tk.config,
                    tk.primary.map((p) => p.id),
                    tk.more.map((p) => p.id),
                    rows,
                  )
                : null,
            ),
          )
          .catch(() => {});
      }
    };
    syncRemote();
    const onRefresh = () => syncRemote();
    if (typeof window !== 'undefined') {
      window.addEventListener('mindlight:refresh-custom-workspaces', onRefresh);
    }
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('mindlight:refresh-custom-workspaces', onRefresh);
      }
    };
  }, [orgId, stakeholderScopeId, toMeta]);

  const createWorkspace = useCallback(
    (
      label: string,
      appearance: { iconId: string; colorId: string },
      onPageReady?: (pageId: string) => void,
      extras?: CustomWorkspaceCreateExtras,
    ) => {
      const created = latestRef.current.addCustomWorkspace({
        label,
        baseWorkspace: 'programs',
        group: 'primary',
        iconId: appearance.iconId,
        colorId: appearance.colorId,
      });
      if (!created) return null;
      publishCustomWorkspaceMeta(toMeta(created));
      onPublishLegacy({ id: created.id, label: created.label });
      const applySavedPageId = (savedId: string) => {
        const updated = latestRef.current.updateCustomWorkspace(created.id, { pageId: savedId });
        if (updated && latestRef.current.selectedCustomId === created.id) {
          publishCustomWorkspaceMeta(toMeta(updated));
        }
        onPageReady?.(savedId);
      };
      if (orgId) {
        void workspacePageApi
          .create(orgId, 'programs', created.label, {
            iconId: appearance.iconId,
            colorId: appearance.colorId,
            railGroup: 'primary',
          })
          .then(async (res) => {
            if (!res.data) return;
            if (extras?.csvUpload) {
              await persistStakeholderCustomWorkspace({
                workspaceScopeId: orgId,
                scopeKind: 'nonprofit',
                label: created.label,
                appearance,
                extras,
              }).catch(() => {});
            }
            applySavedPageId(res.data.id);
          })
          .catch(() => {});
      } else if (stakeholderScopeId) {
        void persistStakeholderCustomWorkspace({
          workspaceScopeId: stakeholderScopeId,
          scopeKind: scopeKind === 'nonprofit' ? 'nonprofit' : 'principal',
          label: created.label,
          appearance,
          extras,
        })
          .then((ws) => applySavedPageId(ws.id))
          .catch(() => {});
      }
      return created;
    },
    [onPublishLegacy, orgId, scopeKind, stakeholderScopeId, toMeta],
  );

  const updateAppearance = useCallback(
    (customId: string, patch: { iconId?: string; colorId?: string; group?: RailGroupTarget }) => {
      const tk = latestRef.current;
      const existing = tk.config.customWorkspaces.find((cw) => cw.id === customId);
      if (!existing) return;
      if (patch.group && patch.group !== existing.group)
        tk.moveBetweenGroups(customId, patch.group);
      const updated =
        patch.iconId !== undefined || patch.colorId !== undefined
          ? tk.updateCustomWorkspace(customId, {
              ...(patch.iconId !== undefined ? { iconId: patch.iconId } : {}),
              ...(patch.colorId !== undefined ? { colorId: patch.colorId } : {}),
            })
          : { ...existing, ...(patch.group ? { group: patch.group } : {}) };
      if (updated && tk.selectedCustomId === customId) publishCustomWorkspaceMeta(toMeta(updated));
      if (orgId && existing.pageId) {
        void workspacePageApi
          .updateAppearance(existing.pageId, {
            ...(patch.iconId !== undefined ? { iconId: patch.iconId } : {}),
            ...(patch.colorId !== undefined ? { colorId: patch.colorId } : {}),
            ...(patch.group !== undefined ? { railGroup: patch.group } : {}),
          })
          .catch(() => {});
      } else if (stakeholderScopeId && existing.pageId) {
        void stakeholderWorkspacesApi
          .updateCustomWorkspace(existing.pageId, stakeholderScopeId, {
            ...(patch.iconId ? { iconName: patch.iconId } : {}),
            ...(patch.colorId ? { colorId: patch.colorId } : {}),
          })
          .catch(() => {});
      }
    },
    [orgId, stakeholderScopeId, toMeta],
  );

  const renameWorkspace = useCallback(
    (customId: string, nextLabel: string) => {
      const trimmed = nextLabel.trim();
      const tk = latestRef.current;
      const existing = trimmed ? tk.config.customWorkspaces.find((cw) => cw.id === customId) : null;
      if (!existing) return;
      const updated = tk.updateCustomWorkspace(customId, { label: trimmed });
      if (updated && tk.selectedCustomId === customId) {
        publishCustomWorkspaceMeta(toMeta(updated));
        onPublishLegacy({ id: updated.id, label: updated.label });
      }
      if (orgId && existing.pageId) {
        void workspacePageApi.rename(existing.pageId, trimmed).catch(() => {});
      } else if (stakeholderScopeId && existing.pageId) {
        void stakeholderWorkspacesApi
          .updateCustomWorkspace(existing.pageId, stakeholderScopeId, { label: trimmed })
          .catch(() => {});
      }
    },
    [onPublishLegacy, orgId, stakeholderScopeId, toMeta],
  );

  const deleteWorkspace = useCallback(
    (customId: string) => {
      const tk = latestRef.current;
      const existing = tk.config.customWorkspaces.find((cw) => cw.id === customId);
      const wasActive = tk.selectedCustomId === customId;
      tk.removeCustomWorkspace(customId);
      if (wasActive) {
        publishCustomWorkspaceMeta(null);
        onPublishLegacy(null);
        setActiveTab('home');
      }
      if (orgId && existing?.pageId) {
        void workspacePageApi.archive(existing.pageId).catch(() => {});
      } else if (stakeholderScopeId && existing?.pageId) {
        void stakeholderWorkspacesApi
          .archiveCustomWorkspace(existing.pageId, stakeholderScopeId)
          .catch(() => {});
      }
    },
    [onPublishLegacy, orgId, setActiveTab, stakeholderScopeId],
  );

  return { toMeta, createWorkspace, updateAppearance, renameWorkspace, deleteWorkspace };
}
