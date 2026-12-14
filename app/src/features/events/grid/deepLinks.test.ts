import { describe, expect, it } from 'vitest';
import { cardForTabId, EVENTS_CARD_KEYS } from './deepLinks';

describe('cardForTabId', () => {
  // Every sub-tab id in `eventsTabGroups.ts`, listed by hand: importing the groups here
  // would load the dashboard's icon and accent modules into a pure test.
  it.each([
    ['overview', 'next'],
    ['calendar', 'calendar'],
    ['collateral', 'collateral'],
    ['ticketing', 'ticketing'],
    ['auction', 'auction'],
    ['attendance', 'attendance'],
  ])('opens %s in the %s card, bare or as the dashboard writes it', (tab, card) => {
    expect(cardForTabId(tab)).toBe(card);
    expect(cardForTabId(`events:${tab}`)).toBe(card);
    expect(cardForTabId(` events : ${tab} `)).toBe(card);
    expect(EVENTS_CARD_KEYS).toContain(card);
  });

  it('reads only the first segment after events:, as the sub-tab model does', () => {
    expect(cardForTabId('events:auction:lot-7')).toBe('auction');
  });

  const elsewhere = ['plan', 'constructor', 'programs:overview', 'auction:overview'];
  it.each([null, undefined, '', 'events', 'events:', 'Overview', ...elsewhere])(
    'opens the page itself for %s',
    (tab) => {
      expect(cardForTabId(tab)).toBeNull();
    },
  );
});
