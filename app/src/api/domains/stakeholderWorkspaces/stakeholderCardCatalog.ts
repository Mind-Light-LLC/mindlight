/**
 * Canonical data-orchestration catalog for all six stakeholder disciplines.
 *
 * Each discipline maps to Primary and More rail rooms, and each room to
 * size-appropriated cards (`1x1 | 2x1 | 2x2 | 4x1`) carrying authority
 * (`auto | approve | human_only`), canonical actionId, in-place PDF/report
 * specification, backend lineage, and an honest Day-Zero empty-state door.
 */

import type { CardSizeSpan, WorkspaceStakeholderKind } from './types';
import {
  BOARD_CATALOG_ENTRY,
  FOUNDATION_CATALOG_ENTRY,
  NONPROFIT_CATALOG_ENTRY,
} from './stakeholderCardKinds';
import {
  BENEFICIARY_CATALOG_ENTRY,
  CORPORATE_CATALOG_ENTRY,
  DONOR_CATALOG_ENTRY,
} from './stakeholderCardKindsPartners';
import {
  resolveCardAuthority,
  resolveCardDefaultRelay,
  resolveCardDocumentSpec,
  resolveCardStencil,
  type StakeholderCardDefinition,
  type StakeholderCatalogEntry,
  type StakeholderRoomDefinition,
} from './stakeholderCardParts';

export {
  resolveCardAuthority,
  resolveCardDefaultRelay,
  resolveCardDocumentSpec,
  resolveCardStencil,
};

export type {
  CatalogIconName,
  DisciplineCardMeta,
  StakeholderCardDefinition,
  StakeholderCardLineage,
  StakeholderCatalogEntry,
  StakeholderEmptyDoor,
  StakeholderRoomDefinition,
} from './stakeholderCardParts';

export const STAKEHOLDER_CARD_CATALOG: Readonly<
  Record<WorkspaceStakeholderKind, StakeholderCatalogEntry>
> = {
  nonprofit: NONPROFIT_CATALOG_ENTRY,
  board: BOARD_CATALOG_ENTRY,
  foundation: FOUNDATION_CATALOG_ENTRY,
  corporate: CORPORATE_CATALOG_ENTRY,
  donor: DONOR_CATALOG_ENTRY,
  beneficiary: BENEFICIARY_CATALOG_ENTRY,
};

const ROOM_KEY_ALIASES: Readonly<
  Partial<Record<WorkspaceStakeholderKind, Readonly<Record<string, string>>>>
> = {
  nonprofit: { finances: 'financials', compliance: 'verification' },
  board: { 'board-overview': 'home', 'cash-runway': 'fiduciary', committees: 'packets' },
  foundation: { portfolio: 'home', compliance: 'compliance-standing' },
  corporate: {
    'csr-overview': 'home',
    'matching-pool': 'giving',
    'team-shifts': 'volunteering',
  },
  donor: { giving: 'home', 'my-giving': 'home', 'volunteer-shifts': 'volunteering' },
  beneficiary: { 'my-benefits': 'home', 'food-pantry': 'pantry', 'family-services': 'programs' },
};

/** Primary rooms in rail order, then More rooms in rail order. */
export function roomsForStakeholder(kind: WorkspaceStakeholderKind): StakeholderRoomDefinition[] {
  const entry = STAKEHOLDER_CARD_CATALOG[kind];
  const byOrder = (a: StakeholderRoomDefinition, b: StakeholderRoomDefinition) =>
    a.railOrder - b.railOrder;
  return [...[...entry.primaryRooms].sort(byOrder), ...[...entry.moreRooms].sort(byOrder)];
}

export function findStakeholderRoom(
  kind: WorkspaceStakeholderKind,
  roomKey: string,
): StakeholderRoomDefinition | null {
  const rooms = roomsForStakeholder(kind);
  const direct = rooms.find((r) => r.key === roomKey);
  if (direct) return direct;
  const aliasTarget = ROOM_KEY_ALIASES[kind]?.[roomKey];
  return aliasTarget ? (rooms.find((r) => r.key === aliasTarget) ?? null) : null;
}

export interface ResolvedRoomCard {
  definition: StakeholderCardDefinition;
  sizeSpan: CardSizeSpan;
  positionIndex: number;
  hidden: boolean;
}

/**
 * Merge persisted layout rows over a room's catalog defaults. Unknown persisted
 * card keys are ignored; cards without a row keep their default span and
 * catalog order after the persisted ones.
 */
export function resolveRoomLayout(
  roomDef: StakeholderRoomDefinition,
  persisted: ReadonlyArray<{
    cardKey: string;
    sizeSpan: CardSizeSpan;
    positionIndex: number;
    hidden: boolean;
  }>,
): ResolvedRoomCard[] {
  const saved = new Map(persisted.map((p) => [p.cardKey, p]));
  const base = persisted.length;
  return roomDef.cards
    .map((definition, index): ResolvedRoomCard => {
      const row = saved.get(definition.key);
      return row
        ? {
            definition,
            sizeSpan: row.sizeSpan,
            positionIndex: row.positionIndex,
            hidden: row.hidden,
          }
        : {
            definition,
            sizeSpan: definition.defaultSpan,
            positionIndex: base + index,
            hidden: false,
          };
    })
    .sort((a, b) => a.positionIndex - b.positionIndex);
}
