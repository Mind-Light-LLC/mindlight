/**
 * Explicit allowlist controlling which stakeholder workspaces render action
 * cards in live `StakeholderWorkspaceSurface` rooms.
 *
 * All stakeholder workspaces (`nonprofit`, `board`, `foundation`, `corporate`,
 * `donor`, and `beneficiary`) have their full catalog of end-to-end Action Cards
 * enabled for production.
 */
import type { StakeholderRoomDefinition, WorkspaceStakeholderKind } from '@api';

export interface StakeholderCardAllowlistOptions {
  readonly testOrgPreview?: boolean;
}

/**
 * Per-stakeholder card allowlist:
 * - `'all'`: render every card defined in `STAKEHOLDER_CARD_CATALOG` for this kind.
 * - `readonly string[]`: render only cards whose `key` is explicitly listed.
 */
export const STAKEHOLDER_WORKSPACE_CARD_ALLOWLIST: Readonly<
  Record<WorkspaceStakeholderKind, 'all' | readonly string[]>
> = {
  nonprofit: 'all',
  board: 'all',
  foundation: 'all',
  corporate: 'all',
  donor: 'all',
  beneficiary: 'all',
};

/**
 * Returns true when a stakeholder kind currently has all workspace action cards
 * removed by policy.
 */
export function isStakeholderWorkspaceEmptyByPolicy(
  kind: WorkspaceStakeholderKind,
  _options?: StakeholderCardAllowlistOptions,
): boolean {
  const entry = STAKEHOLDER_WORKSPACE_CARD_ALLOWLIST[kind];
  return entry !== 'all' && entry.length === 0;
}

/**
 * Filters a room's catalog cards through the stakeholder workspace allowlist.
 */
export function filterRoomCardsForWorkspace(
  kind: WorkspaceStakeholderKind,
  room: StakeholderRoomDefinition,
  _options?: StakeholderCardAllowlistOptions,
): StakeholderRoomDefinition {
  const allowlist = STAKEHOLDER_WORKSPACE_CARD_ALLOWLIST[kind];
  if (allowlist === 'all') return room;
  if (allowlist.length === 0) {
    return { ...room, cards: [] };
  }
  const allowed = new Set(allowlist);
  return {
    ...room,
    cards: room.cards.filter((card) => allowed.has(card.key)),
  };
}
