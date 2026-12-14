/**
 * CardLayoutStore for a custom workspace page: synchronizes card placements with
 * `public.workspace_workflow_placements` (`page_id = pageId`) through `@api` so every
 * teammate in the nonprofit sees the same starter cards and edits, while keeping
 * `createLocalCardLayoutStore()` synchronized for instant `peek()` and offline fallback.
 */
import { workspaceCardLayoutApi, workspaceWorkflowPlacementApi } from '@api';
import type { WorkspaceCardKey } from '@api';
import { createLocalCardLayoutStore } from '@features/widgets';
import type { CardLayoutStore } from '@features/widgets';

type LayoutRow = Awaited<ReturnType<CardLayoutStore['load']>>[number];

export interface WorkspacePageCardLayoutStoreOptions {
  nonprofitId: string;
  pageId: string | null | undefined;
  localStore?: CardLayoutStore;
  layoutApi?: Pick<typeof workspaceCardLayoutApi, 'load' | 'arrange'>;
  placementApi?: Pick<typeof workspaceWorkflowPlacementApi, 'keep' | 'remove' | 'move' | 'resize'>;
}

export function createWorkspacePageCardLayoutStore(
  options: WorkspacePageCardLayoutStoreOptions,
): CardLayoutStore {
  const local = options.localStore ?? createLocalCardLayoutStore();
  const pageId = options.pageId?.trim() || null;
  const orgId = options.nonprofitId.trim();
  const layoutApi = options.layoutApi ?? workspaceCardLayoutApi;
  const placementApi = options.placementApi ?? workspaceWorkflowPlacementApi;

  if (!orgId || !pageId) {
    return local;
  }

  return {
    peek(scope) {
      return local.peek?.(scope) ?? null;
    },
    async load(scope) {
      try {
        const res = await layoutApi.load(orgId, 'programs', pageId);
        if (res.data && res.data.arranged) {
          const rows: LayoutRow[] = [
            ...res.data.placements.map((p, idx) => ({
              key: p.key,
              order: p.position ?? idx,
              colSpan: p.colSpan ?? null,
              rowSpan: p.rowSpan ?? null,
              removed: false,
            })),
            ...res.data.removed.map((p, idx) => ({
              key: p.key,
              order: p.position ?? idx,
              colSpan: p.colSpan ?? null,
              rowSpan: p.rowSpan ?? null,
              removed: true,
            })),
          ];
          await local.save(scope, rows);
          return rows;
        }
      } catch {
        /* offline or test environment without Supabase client */
      }
      return local.load(scope);
    },
    async save(scope, rows) {
      await local.save(scope, rows);
      const liveRows = rows.filter((r) => !r.removed).sort((a, b) => a.order - b.order);
      try {
        const current = await layoutApi.load(orgId, 'programs', pageId);
        if (!current.data) return;
        if (!current.data.arranged) {
          if (liveRows.length === 0) return;
          await layoutApi.arrange(
            orgId,
            'programs',
            pageId,
            liveRows.map((r) => ({
              key: r.key as WorkspaceCardKey,
              colSpan: r.colSpan ?? null,
              rowSpan: r.rowSpan ?? null,
            })),
          );
          return;
        }

        const prevByKey = new Map(current.data.placements.map((p) => [p.key as string, p]));
        const nextKeys = new Set(liveRows.map((r) => r.key));

        for (const [oldKey, oldPlacement] of prevByKey) {
          if (!nextKeys.has(oldKey)) {
            await placementApi.remove(orgId, 'programs', pageId, oldPlacement.id);
          }
        }
        for (let idx = 0; idx < liveRows.length; idx += 1) {
          const row = liveRows[idx];
          const prev = prevByKey.get(row.key);
          let placementId = prev?.id ?? null;
          if (!prev) {
            const kept = await placementApi.keep(orgId, 'programs', pageId, row.key);
            placementId = kept.data?.id ?? null;
          }
          if (placementId && prev && prev.position !== idx) {
            await placementApi.move(orgId, 'programs', pageId, placementId, idx);
          }
          if (
            placementId &&
            row.colSpan &&
            row.rowSpan &&
            (!prev || prev.colSpan !== row.colSpan || prev.rowSpan !== row.rowSpan)
          ) {
            await placementApi.resize(orgId, 'programs', pageId, placementId, {
              colSpan: row.colSpan,
              rowSpan: row.rowSpan,
            });
          }
        }
      } catch {
        /* local shadow already persisted */
      }
    },
    subscribe(listener) {
      return local.subscribe?.(listener) ?? (() => {});
    },
  };
}
