import { useCallback } from 'react';
import { isDashboardStakeholderKind } from '@api';
import type { CardLayoutStore } from '@features/widgets';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { RailCustomWorkspace } from '../../railToolkitLayout';
import type { CustomWorkspaceCreateExtras } from '../useSyncedCustomWorkspaces';
import type { GenesisCreateInput } from './genesisTypes';
import { persistGenesisCards } from './persistGenesisCards';
import type { GenesisLayoutApi, PersistGenesisCardsResult } from './persistGenesisCards';

const UNCLAIMED_ID = 'unclaimed-user-dashboard';

export interface UseGenesisCreateOptions {
  createWorkspace: (
    label: string,
    appearance: { iconId: string; colorId: string },
    onPageReady?: (pageId: string) => void,
    extras?: CustomWorkspaceCreateExtras,
  ) => RailCustomWorkspace | null;
  closeAll: () => void;
  onPageReady?: (pageId: string, input: GenesisCreateInput) => void;
  /**
   * The organization whose page gets the cards. Left out, it is read from the workspace,
   * and a stakeholder view saves none (its pages are not organization workspace pages).
   */
  nonprofitId?: string | null;
  /** Hears what was saved once the kept cards are written. */
  onCardsPersisted?: (pageId: string, result: PersistGenesisCardsResult) => void;
  layoutApi?: GenesisLayoutApi;
  localStore?: CardLayoutStore;
}

function realOrgId(value: unknown): string | null {
  const id = typeof value === 'string' ? value.trim() : '';
  return id && id !== UNCLAIMED_ID ? id : null;
}

/** The organization a Genesis workspace page belongs to, or null when it has none. */
function useGenesisOrgId(explicit: string | null | undefined): string | null {
  const workspace = useWorkspace() as { nonprofitId?: unknown };
  const stakeholder = useStakeholderPrincipal();
  if (explicit !== undefined) return realOrgId(explicit);
  const isStakeholder =
    Boolean(stakeholder.activePrincipal) && isDashboardStakeholderKind(stakeholder.principalKind);
  return isStakeholder ? null : realOrgId(workspace.nonprofitId);
}

/**
 * Wraps `synced.createWorkspace` for the Genesis popover so the popover closes
 * only after a workspace page save succeeds and returns a real page id. Once that
 * id is back, the cards the person kept in the sheet become the page's layout.
 */
export function useGenesisCreate({
  createWorkspace,
  closeAll,
  onPageReady,
  nonprofitId,
  onCardsPersisted,
  layoutApi,
  localStore,
}: UseGenesisCreateOptions): (input: GenesisCreateInput) => void {
  const orgId = useGenesisOrgId(nonprofitId);
  return useCallback(
    (input: GenesisCreateInput) => {
      const trimmed = input.name.trim();
      if (!trimmed) return;
      let created: RailCustomWorkspace | null = null;
      const handleReady = (pageId: string) => {
        const cards = input.payload?.cards;
        if (orgId && pageId && cards && cards.length > 0) {
          void persistGenesisCards({
            nonprofitId: orgId,
            pageId,
            customWorkspaceId: created?.id ?? null,
            cards,
            layoutApi,
            localStore,
          }).then((result) => onCardsPersisted?.(pageId, result));
        }
        onPageReady?.(pageId, input);
        closeAll();
      };
      const appearance = { iconId: input.iconId, colorId: input.colorId };
      if (input.csvStore) {
        created = createWorkspace(trimmed, appearance, handleReady, {
          sourceMode: 'csv',
          schemaColumns: [...input.csvStore.columns],
          csvUpload: {
            fileName: input.csvStore.fileName,
            csvText: input.csvStore.csvText,
          },
        });
        return;
      }
      created = createWorkspace(trimmed, appearance, handleReady);
    },
    [closeAll, createWorkspace, layoutApi, localStore, onCardsPersisted, onPageReady, orgId],
  );
}
