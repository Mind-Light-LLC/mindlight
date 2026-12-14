import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { BOARD_MORE_SAMPLE_STENCILS } from './testOrgSampleStencilsBoardMore';

describe('BOARD_MORE_SAMPLE_STENCILS', () => {
  it('matches catalog stencil kinds for board governance and audit cards without personal names', () => {
    const allBoardCards = [
      ...STAKEHOLDER_CARD_CATALOG.board.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.board.moreRooms,
    ].flatMap((r) => r.cards);

    for (const [key, payload] of Object.entries(BOARD_MORE_SAMPLE_STENCILS)) {
      const def = allBoardCards.find((c) => c.key === key);
      expect(def, `Unknown board card key ${key}`).toBeDefined();
      expect(payload.kind).toBe(resolveCardStencil(def!).kind);
    }
    expect(Object.keys(BOARD_MORE_SAMPLE_STENCILS)).toEqual([
      'board-signed-minutes-vault',
      'inspect-audit-log',
      'board-conflict-disclosures',
      'board-signatory-matrix',
    ]);
  });
});
