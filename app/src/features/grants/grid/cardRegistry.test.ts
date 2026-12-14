import { describe, expect, it } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import { placementKey } from '@features/widgets';
import type { LayoutSeed } from '@features/widgets';
import { AWARDS_CARDS } from './cards/awards';
import { DEADLINES_CARDS } from './cards/deadlines';
import { LIBRARY_CARDS } from './cards/library';
import { PIPELINE_CARDS } from './cards/pipeline';
import { GRANTS_CARD_MODULES, GRANTS_SEEDS, grantsCardRegistry } from './cardRegistry';

// What the group lists hold now, so a card cell lands without editing this file.
const LISTED = [...DEADLINES_CARDS, ...PIPELINE_CARDS, ...AWARDS_CARDS, ...LIBRARY_CARDS];
const listedKeys = LISTED.map((module) => placementKey(module.card, 'grants'));
const keyOf = (seed: LayoutSeed) => (typeof seed === 'string' ? seed : seed.key);

describe('the Grants card registry', () => {
  it('holds every card its group lists name, the page’s own two among them', () => {
    expect(grantsCardRegistry.page).toBe('grants');
    expect(GRANTS_CARD_MODULES).toEqual(LISTED);
    const keys = [...grantsCardRegistry.modules.keys()];
    expect(keys).toEqual(listedKeys);
    expect(keys).toEqual(expect.arrayContaining(['deadlines', 'approvals']));
  });

  it('uses only keys the closed catalog knows, so every saved row is read back', () => {
    const known = WORKSPACE_CARD_KEYS.grants as readonly string[];
    for (const key of listedKeys) expect(known).toContain(key);
    for (const seed of GRANTS_SEEDS) expect(known).toContain(keyOf(seed));
  });

  it('seeds the page as pages.md lists it, placing every seeded card that has landed', () => {
    expect(GRANTS_SEEDS).toEqual([
      'deadlines',
      'draft',
      'approvals',
      'matches',
      'applications',
      'awards',
      'library',
    ]);
    // The shell's `defaultLayout` places a seed its catalog holds and leaves out the rest.
    const seeded = GRANTS_SEEDS.map(keyOf);
    const placed = seeded.filter((key) => grantsCardRegistry.catalog.has(key));
    expect(placed).toEqual(seeded.filter((key) => listedKeys.includes(key)));
    expect(placed).toEqual(expect.arrayContaining(['deadlines', 'approvals']));
    expect(grantsCardRegistry.catalog.get('deadlines')?.defaultSize).toEqual({
      colSpan: 2,
      rowSpan: 2,
    });
    expect(grantsCardRegistry.catalog.get('approvals')?.fixed).toBe(true);
  });

  it('declares closed stencil and expanded stencil without Popup or Face on all 11 cards', () => {
    expect(GRANTS_CARD_MODULES).toHaveLength(11);
    for (const mod of GRANTS_CARD_MODULES) {
      expect('stencil' in mod && Boolean(mod.stencil)).toBe(true);
      expect('expanded' in mod && Boolean(mod.expanded)).toBe(true);
      expect('Popup' in mod && mod.Popup).toBeFalsy();
      expect('Face' in mod && mod.Face).toBeFalsy();
    }
  });
});
