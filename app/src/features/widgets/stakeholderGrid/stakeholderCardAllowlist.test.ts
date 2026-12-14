import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, WORKSPACE_STAKEHOLDER_KINDS, roomsForStakeholder } from '@api';
import {
  STAKEHOLDER_WORKSPACE_CARD_ALLOWLIST,
  filterRoomCardsForWorkspace,
  isStakeholderWorkspaceEmptyByPolicy,
} from './stakeholderCardAllowlist';

describe('stakeholderCardAllowlist', () => {
  it('enables all catalog action cards across every production stakeholder workspace kind', () => {
    for (const kind of WORKSPACE_STAKEHOLDER_KINDS) {
      expect(STAKEHOLDER_WORKSPACE_CARD_ALLOWLIST[kind]).toBe('all');
      expect(isStakeholderWorkspaceEmptyByPolicy(kind)).toBe(false);
      expect(STAKEHOLDER_CARD_CATALOG[kind].primaryRooms.length).toBeGreaterThan(0);

      for (const room of roomsForStakeholder(kind)) {
        const filtered = filterRoomCardsForWorkspace(kind, room);
        expect(filtered.key).toBe(room.key);
        expect(filtered.label).toBe(room.label);
        expect(filtered.cards).toEqual(room.cards);
        expect(filtered.cards.length).toBeGreaterThan(0);
      }
    }
  });
});
