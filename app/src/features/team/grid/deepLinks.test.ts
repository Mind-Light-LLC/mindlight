import { describe, expect, it } from 'vitest';
import { TEAM_TAB_GROUPS } from '../teamTabGroups';
import { TEAM_CARD_KEYS, cardForTabId } from './deepLinks';

describe('cardForTabId', () => {
  it('opens the card that holds each of today tabs, bare or as the dashboard writes it', () => {
    const cards: Record<string, string> = {
      directory: 'staff',
      'vol-overview': 'volunteers',
      'vol-people': 'volunteers',
      'vol-opportunities': 'opportunities',
      'field-reports': 'field-reports',
      routing: 'routing',
      board: 'board',
    };
    for (const [tab, card] of Object.entries(cards)) {
      expect(cardForTabId(tab)).toBe(card);
      expect(cardForTabId(`team:${tab}`)).toBe(card);
      expect(cardForTabId(` team : ${tab} :detail`)).toBe(card);
    }
  });

  it('maps every tab the Team page renders today to a card the page holds', () => {
    const tabIds = TEAM_TAB_GROUPS.flatMap((group) => group.children.map((child) => child.id));
    expect(tabIds.length).toBeGreaterThanOrEqual(4);
    for (const id of tabIds) {
      expect(TEAM_CARD_KEYS, `team:${id} has no card`).toContain(cardForTabId(`team:${id}`));
    }
  });

  it('returns null, which means the page itself, for anything else', () => {
    for (const id of [
      'chat',
      'team',
      'team:nope',
      'programs:board',
      'leadership',
      '',
      null,
      undefined,
    ]) {
      expect(cardForTabId(id)).toBeNull();
    }
  });
});
