import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, roomsForStakeholder, type WorkspaceStakeholderKind } from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from '../stakeholderCardProjections';
import { resolveActionsForCard } from './cardActionRegistry';

const FIVE_WORKSPACES: readonly WorkspaceStakeholderKind[] = [
  'nonprofit',
  'foundation',
  'corporate',
  'donor',
  'beneficiary',
];

describe('cardActionRegistry', () => {
  it('resolves at least one executable governed action for every card across all 5 workspaces and 33 tabs', async () => {
    let totalCardsChecked = 0;

    for (const kind of FIVE_WORKSPACES) {
      expect(STAKEHOLDER_CARD_CATALOG[kind]).toBeDefined();
      const rooms = roomsForStakeholder(kind).filter(
        (r) => r.key !== 'settings' && r.key !== 'fiduciary-log',
      );
      for (const room of rooms) {
        for (const card of room.cards) {
          totalCardsChecked += 1;
          const actions = resolveActionsForCard(kind, card);
          expect(actions.length).toBeGreaterThan(0);

          const primary = actions[0];
          const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
          const ctx = {
            principalKind: kind,
            principalId: `prin-${kind}`,
            workspaceScopeId: `mind-light-test-nonprofit:preview:${kind}`,
            targetNonprofitId: 'mind-light-test-nonprofit',
            orgName: 'San Lorenzo Family Help Center',
            card,
            data,
            formValues: {},
          };

          const label = primary.buttonLabel(ctx);
          expect(label.length).toBeGreaterThan(2);

          const envelope = primary.buildEnvelope(ctx);
          expect(envelope.title.length).toBeGreaterThan(2);
          expect(envelope.citations.length).toBeGreaterThan(0);
          expect(envelope.title).not.toContain('—');
          expect(envelope.subtitle).not.toContain('—');
        }
      }
    }

    expect(totalCardsChecked).toBe(125);
  });

  it('resolves explicit Board & Fiduciary Governors actions for all 21 Board cards across all 6 rooms', () => {
    const rooms = roomsForStakeholder('board').filter((r) => r.key !== 'settings');
    let boardCardsChecked = 0;
    for (const room of rooms) {
      for (const card of room.cards) {
        boardCardsChecked += 1;
        const actions = resolveActionsForCard('board', card);
        expect(actions.length).toBeGreaterThan(0);
        expect(actions[0].id.startsWith('board-action-')).toBe(true);
      }
    }
    expect(boardCardsChecked).toBe(21);
  });
});
