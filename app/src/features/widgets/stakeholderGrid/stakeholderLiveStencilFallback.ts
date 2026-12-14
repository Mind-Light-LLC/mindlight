import type { StakeholderCardDefinition } from '@api';
import type {
  StakeholderCardResolvedData,
  StakeholderRoomLiveBundle,
} from './stakeholderCardProjections';
import { latestIsoTimestamp } from './stakeholderLiveStateResolver';
import { makeStencilStatus, type StakeholderStencilPayload } from './stakeholderStencilModels';

export function buildExtraFallbackStencil(
  card: StakeholderCardDefinition,
  bundle: StakeholderRoomLiveBundle,
  resolved: StakeholderCardResolvedData,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  const baseSync = resolved.citation.syncedAtIso;

  switch (card.key) {
    case 'people': {
      if (bundle.memberships.length === 0) return null;
      const roleCounts = new Map<string, number>();
      for (const m of bundle.memberships) {
        roleCounts.set(m.roleTier, (roleCounts.get(m.roleTier) ?? 0) + 1);
      }
      return {
        syncedAtIso: latestIsoTimestamp(
          bundle.memberships.map((m) => m.createdAt),
          baseSync,
        ),
        payload: {
          kind: 'roster',
          total: bundle.memberships.length,
          unit: bundle.memberships.length === 1 ? 'seat' : 'seats',
          members: bundle.memberships.slice(0, 5).map((m) => ({
            id: m.id,
            title: m.principal?.displayName ?? m.title ?? m.roleTier,
            detail: m.roleTier,
            kind: 'person',
            status: makeStencilStatus(m.roleTier, 'ok'),
          })),
          byStatus: [...roleCounts.entries()].map(([role, count]) => ({
            label: role,
            tone: 'ok' as const,
            count,
          })),
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'custom-workspaces': {
      if (bundle.customWorkspaces.length === 0 && bundle.storeRows.length === 0) return null;
      const first = bundle.customWorkspaces[0];
      return {
        syncedAtIso: latestIsoTimestamp(
          [
            ...bundle.customWorkspaces.map((w) => w.updatedAt),
            ...bundle.storeRows.map((r) => r.createdAt),
          ],
          baseSync,
        ),
        payload: {
          kind: 'setup',
          title: first?.label ?? 'Custom workspaces',
          message: first?.provenanceSummary ?? resolved.subline,
          startLabel: 'Describe a workspace',
          actionTarget: card.emptyState.actionTarget,
          steps: bundle.customWorkspaces.slice(0, 3).map((w) => ({
            label: w.label,
            done: true,
          })),
        },
      };
    }
    default:
      return null;
  }
}
