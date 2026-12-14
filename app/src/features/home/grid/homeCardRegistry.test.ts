import { describe, expect, it } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import { placementKey } from '@features/widgets';
import type { LayoutSeed } from '@features/widgets';
import { attentionCards } from './cards/attention';
import { borrowedCards } from './cards/borrowed';
import { recordCards } from './cards/record';
import { HOME_CARD_MODULES, HOME_SEEDS, homeCardRegistry } from './homeCardRegistry';

// What the group lists hold now, so a card cell lands without editing this file.
const LISTED = [...attentionCards, ...recordCards, ...borrowedCards];
const listedKeys = LISTED.map((module) => placementKey(module.card, 'home'));
const keyOf = (seed: LayoutSeed) => (typeof seed === 'string' ? seed : seed.key);
const OWN_SEEDS = ['waiting', 'since', 'week', 'phil'];

describe('homeCardRegistry', () => {
  it('lists every card its groups name under its saved key, each from the closed catalog', () => {
    expect(homeCardRegistry.page).toBe('home');
    expect(HOME_CARD_MODULES).toEqual(LISTED);
    const keys = [...homeCardRegistry.modules.keys()];
    expect(keys).toEqual(listedKeys);
    expect(keys).toEqual(expect.arrayContaining(['waiting', 'phil']));
    for (const module of HOME_CARD_MODULES) {
      const key = placementKey(module.card, 'home');
      expect(WORKSPACE_CARD_KEYS.home).toContain(key);
      expect(homeCardRegistry.catalog.get(key)).toBe(module.card);
    }
    // Home's own cards are Home's; a borrowed card keeps its own page and colour.
    for (const module of [...attentionCards, ...recordCards]) expect(module.card.page).toBe('home');
  });

  it("seeds Home's own four cards in page order; a key without a module waits for its cell", () => {
    const seeded = HOME_SEEDS.map(keyOf);
    expect(seeded.filter((key) => OWN_SEEDS.includes(key))).toEqual(OWN_SEEDS);
    for (const key of seeded) expect(WORKSPACE_CARD_KEYS.home).toContain(key);
    for (const key of seeded) {
      expect(homeCardRegistry.catalog.has(key)).toBe(listedKeys.includes(key));
    }
  });
});
